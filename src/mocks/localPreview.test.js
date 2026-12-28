import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getLocalPreviewEvents,
  getLocalPreviewPrivateGet,
  getLocalPreviewPrivatePatch,
  getLocalPreviewPrivatePost,
  getLocalPreviewPrivatePut,
  getLocalPreviewPublicGet,
} from './localPreview.js'
import { getRestoreBlockedReason } from '../pages/closedEventsPage/utils/closedEventRestore.js'
import { formatDate } from '../pages/dashBoardPage/utils/formatStrings.js'
import { getRemainingDays, isBeforeActiveUntil } from '../utils/eventExpiration.js'
import { isResultUnknownError } from '../apis/requestTimeout.js'

const searchUrl = (id, values) => `/v1/events/${id}/search?${new URLSearchParams(values)}`

test('샘플 파일과 폼의 공개 조회 화면에 검색 항목을 제공한다', async () => {
  for (const [id, eventType] of [['preview-file-002', 'FILE'], ['preview-form-001', 'FORM']]) {
    const { data } = await getLocalPreviewPublicGet(`/v1/events/${id}/summary`)
    // 실제 서버 응답처럼 eventId 를 담아, 결과 화면에서 돌아올 때 같은 이벤트인지 확인할 수 있다
    assert.equal(data.eventId, id)
    assert.equal(data.eventType, eventType)
    assert.ok(data.eventTitle)
    assert.deepEqual(data.searchColumns, ['이름', '학번'])
  }
})

test('이름과 학번이 일치하면 파일 결과의 표시 항목을 돌려준다', async () => {
  const result = await getLocalPreviewPublicGet(searchUrl('preview-file-002', { 이름: '조성찬', 학번: '24' }))
  assert.equal(result.isSuccess, true)
  assert.deepEqual(result.data.answers, { 이름: '조성찬', 학번: '24', '합격 여부': '선발' })
})

test('폼의 샘플 정보로 신청 완료 결과를 볼 수 있다', async () => {
  const result = await getLocalPreviewPublicGet(searchUrl('preview-form-001', { 이름: '조성찬', 학번: '24' }))
  assert.equal(result.isSuccess, true)
  assert.equal(result.data.answers['신청 상태'], '신청 완료')
})

test('여러 검색 항목이 있는 파일은 모든 항목이 일치해야 한다', async () => {
  const values = { 이름: '조성찬', 연락처: '010-1234-5678', 소속: '컴퓨터정보공학부' }
  const found = await getLocalPreviewPublicGet(searchUrl('preview-file-004', values))
  assert.equal(found.isSuccess, true)
  const missing = await getLocalPreviewPublicGet(searchUrl('preview-file-004', { ...values, 소속: '' }))
  assert.equal(missing.isSuccess, false)
})

test('다른 값이나 누락한 항목은 결과 없음으로 처리한다', async () => {
  for (const values of [{ 이름: '다른 이름', 학번: '24' }, { 이름: '조성찬' }, { 이름: '조성찬', 학번: '024' }]) {
    const result = await getLocalPreviewPublicGet(searchUrl('preview-file-002', values))
    assert.equal(result.isSuccess, false)
    assert.equal(result.data, undefined)
  }
})

test('검색 값 앞뒤의 공백은 실제 조회처럼 제거한다', async () => {
  const result = await getLocalPreviewPublicGet(searchUrl('preview-file-002', { 이름: ' 조성찬 ', 학번: ' 24 ' }))
  assert.equal(result.isSuccess, true)
})

test('반환된 검색 항목과 결과를 바꿔도 다음 미리보기에 영향을 주지 않는다', async () => {
  const summary = await getLocalPreviewPublicGet('/v1/events/preview-file-002/summary')
  summary.data.searchColumns.push('추가 항목')
  assert.deepEqual((await getLocalPreviewPrivateGet('/v1/events/preview-file-002')).data.searchColumns, ['이름', '학번'])
  const url = searchUrl('preview-file-002', { 이름: '조성찬', 학번: '24' })
  const first = await getLocalPreviewPublicGet(url)
  first.data.answers.이름 = '변경'
  assert.equal((await getLocalPreviewPublicGet(url)).data.answers.이름, '조성찬')
})

test('없는 샘플이나 지원하지 않는 경로는 오류를 돌려준다', async () => {
  for (const url of ['/v1/events/preview-file-999/summary', '/v1/events/preview-file-002/delete']) {
    await assert.rejects(getLocalPreviewPublicGet(url), /로컬 미리보기 응답이 없는 요청/)
  }
})

test('종료 목록은 종료된 샘플 이벤트만 종료 시각과 함께 돌려준다', async () => {
  const { count, events } = await getLocalPreviewPrivateGet('/v1/events/closed')
  assert.equal(count, events.length)
  assert.ok(events.length > 0)
  for (const event of events) {
    assert.equal(event.isActive, false)
    assert.match(event.closedAt, /^\d{4}-\d{2}-\d{2}T/)
  }
})

test('종료 목록은 복구 가능·관리자 종료·기한 만료 상태를 실행한 날과 관계없이 모두 담는다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events/closed')
  // 만료 샘플의 날짜는 고정이라, 연도를 붙일지 정하는 기준 시각도 고정한다.
  const now = new Date(2026, 11, 25)
  assert.deepEqual(
    Object.fromEntries(events.map((event) => [event.id, getRestoreBlockedReason(event, now)])),
    {
      'preview-closed-006': null,
      'preview-closed-007': '관리자에 의해 종료됨',
      'preview-closed-001': '11월 13일 만료',
      'preview-closed-002': '복구 기한 만료',
      'preview-closed-003': '9월 19일 만료',
      'preview-closed-004': '6월 1일 만료',
      'preview-closed-005': '2025년 12월 28일 만료',
    },
  )

  for (const event of events) {
    assert.equal(typeof event.closedByAdmin, 'boolean', event.id)
    assert.equal(typeof event.restorable, 'boolean', event.id)
    // 서버처럼 관리자가 종료하지 않았고 자동 종료 예정 시각이 남은 페이지만 복구할 수 있다.
    assert.equal(event.restorable, !event.closedByAdmin && isBeforeActiveUntil(event.activeUntil), event.id)
  }
})

test('페이지 복구는 복구할 수 있는 종료 샘플에만 성공을 돌려준다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events/closed')
  for (const event of events) {
    const request = getLocalPreviewPrivatePost(`/v1/events/${event.id}/restore`)
    if (event.restorable) assert.deepEqual(await request, { success: true }, event.id)
    else await assert.rejects(request, /로컬 미리보기 응답이 없는 요청/, event.id)
  }
  await assert.rejects(
    getLocalPreviewPrivatePost('/v1/events/preview-closed-999/restore'),
    /로컬 미리보기 응답이 없는 요청/,
  )
})

test('진행 중 목록은 자동 종료 예정일의 여유·임박·당일·없음 상태를 실행한 날과 관계없이 모두 담는다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events')
  const remainingDays = events
    .filter((event) => event.isActive === true)
    .map((event) => getRemainingDays(event.activeUntil))

  assert.ok(remainingDays.some((days) => days > 7), '여유')
  assert.ok(remainingDays.some((days) => days > 0 && days <= 7), '임박')
  assert.ok(remainingDays.includes(0), '당일')
  assert.ok(remainingDays.includes(null), '예정일 없음')
  // 서버처럼 시간대 없는 시각이거나 null 이다.
  for (const event of events) {
    if (event.activeUntil !== null) assert.match(event.activeUntil, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  }
})

test('목록의 인원은 0, 천 단위, 빠진 경우를 모두 담는다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events')
  const counts = events.map((event) => event.count)
  assert.ok(counts.includes(0))
  assert.ok(counts.some((count) => count >= 1000))
  assert.ok(counts.includes(undefined))
})

test('파일 상세는 목록과 같은 명단 수와 자동 종료 예정 시각을 돌려준다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events')
  for (const [id, count] of [['preview-file-002', 248], ['preview-file-004', 1032], ['preview-file-006', 37]]) {
    const listed = events.find((event) => event.id === id)
    const { data } = await getLocalPreviewPrivateGet(`/v1/events/${id}`)
    assert.equal(data.count, count)
    assert.equal(data.activeUntil, listed.activeUntil)
  }
})

test('폼 상세는 목록과 같은 값에 조회 항목을 더해 돌려준다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events')
  for (const id of ['preview-form-001', 'preview-form-003', 'preview-form-005']) {
    const listed = events.find((event) => event.id === id)
    const { success, data } = await getLocalPreviewPrivateGet(`/v1/events/${id}`)
    assert.equal(success, true, id)
    assert.equal(data.eventType, 'FORM')
    assert.ok(Array.isArray(data.searchColumns) && data.searchColumns.length >= 2, id)
    for (const key of ['eventTitle', 'isActive', 'createdAt', 'count', 'viewCount', 'activeUntil', 'formUrl']) {
      assert.equal(data[key], listed[key], `${id} ${key}`)
    }
  }
})

test('파일·폼 상세는 생성일과 조회 수를 목록과 같게 담는다', async () => {
  const { events } = await getLocalPreviewPrivateGet('/v1/events')
  for (const listed of events) {
    const { data } = await getLocalPreviewPrivateGet(`/v1/events/${listed.id}`)
    assert.equal(data.createdAt, listed.createdAt, listed.id)
    assert.equal(data.viewCount, listed.viewCount, listed.id)
    assert.ok(formatDate(data.createdAt), `${listed.id} 생성일`)
    assert.equal(typeof data.viewCount, 'number', `${listed.id} 조회 수`)
  }
})

test('폼 상세의 조회 항목은 공개 조회 화면과 같고, 바꿔도 다음 응답에 남지 않는다', async () => {
  const { data } = await getLocalPreviewPrivateGet('/v1/events/preview-form-001')
  const summary = await getLocalPreviewPublicGet('/v1/events/preview-form-001/summary')
  assert.deepEqual(data.searchColumns, summary.data.searchColumns)
  data.searchColumns.push('추가 항목')
  assert.deepEqual((await getLocalPreviewPrivateGet('/v1/events/preview-form-001')).data.searchColumns, ['이름', '학번'])
})

test('샘플에 없는 이벤트의 상세 조회는 오류를 돌려준다', async () => {
  await assert.rejects(getLocalPreviewPrivateGet('/v1/events/preview-form-999'), /로컬 미리보기 응답이 없는 요청/)
})

test('이벤트 종료는 진행 중 샘플 이벤트에만 성공을 돌려준다', async () => {
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/preview-file-002/close'), { success: true })
  for (const url of ['/v1/events/preview-file-999/close', '/v1/events/preview-file-002/delete']) {
    await assert.rejects(getLocalPreviewPrivatePost(url), /로컬 미리보기 응답이 없는 요청/)
  }
})

test('로컬 미리보기에서 이벤트 생성은 서버 데이터를 바꾸지 않고 성공을 돌려준다', async () => {
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/file', {}, {}, { delayMs: 0 }), { success: true, data: {} })
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/form', {}, {}, { delayMs: 0 }), {
    success: true,
    data: { formUrl: 'https://forms.google.com/example-summer-seminar' },
  })
})

test('로컬 미리보기에서 샘플 이벤트 이름 수정과 활성 파일 이벤트 교체는 성공을 돌려준다', async () => {
  assert.deepEqual(await getLocalPreviewPrivatePatch('/v1/events/preview-file-002/title'), { success: true })
  assert.deepEqual(await getLocalPreviewPrivatePatch('/v1/events/preview-form-001/title'), { success: true })
  assert.deepEqual(await getLocalPreviewPrivatePut('/v1/events/preview-file-002/file'), {
    success: true,
    data: { eventId: 'preview-file-002' },
  })
  await assert.rejects(getLocalPreviewPrivatePatch('/v1/events/preview-file-999/title'), /로컬 미리보기 응답이 없는 요청/)
  await assert.rejects(getLocalPreviewPrivatePut('/v1/events/preview-file-006/file'), /로컬 미리보기 응답이 없는 요청/)
  await assert.rejects(getLocalPreviewPrivatePut('/v1/events/preview-form-001/file'), /로컬 미리보기 응답이 없는 요청/)
})

test('사용자 정보에 관리자 여부가 있어 서비스 관리 메뉴를 볼 수 있다', async () => {
  assert.equal((await getLocalPreviewPrivateGet('/user')).isAdmin, true)
})

test('서비스 관리 데이터는 개발 모드가 아니면 불러오지 않는다', async () => {
  // node --test 는 운영 빌드처럼 개발 모드가 아니다. 데이터는 localPreviewServiceAdmin.test.js 에서 검사한다.
  for (const request of [
    getLocalPreviewPrivateGet('/v1/admin/members?page=0'),
    getLocalPreviewPrivateGet('/v1/admin/issue-count'),
    getLocalPreviewPrivateGet('/v1/admin/stats'),
    getLocalPreviewPrivatePost('/v1/admin/members/12/lock', { reason: '약관 위반' }, {}),
    getLocalPreviewPrivatePost('/v1/admin/pages/812345678904800999/sync', undefined, {}),
  ]) {
    await assert.rejects(request, /개발 모드에서만/)
  }
})

const NO_DELAY = { delayMs: 0 }
const isSheetEvent = (event) => Boolean(event.sheetSpreadsheetId)
const getDetail = async (id) => (await getLocalPreviewPrivateGet(`/v1/events/${id}`)).data
const sync = (name) =>
  getLocalPreviewPrivatePost(`/v1/events/preview-sheet-${name}/sheet/sync`, undefined, {}, NO_DELAY)
const relink = (name, data) => getLocalPreviewPrivatePut(`/v1/events/preview-sheet-${name}/sheet`, data, NO_DELAY)
const readTabs = (name) =>
  getLocalPreviewPrivatePost('/v1/sheets/tabs', { spreadsheetId: `preview-spreadsheet-${name}` }, {}, NO_DELAY)
const readRows = (name, sheetId) =>
  getLocalPreviewPrivatePost(
    '/v1/sheets/rows',
    { spreadsheetId: `preview-spreadsheet-${name}`, sheetId },
    {},
    NO_DELAY,
  )
const catchError = (promise) =>
  promise.then(
    () => assert.fail('오류가 나야 한다'),
    (error) => error,
  )

test('평소 목록의 시트 카드는 평소와 확인할 행 2개뿐이고 엑셀과 폼 카드는 그대로 있다', async () => {
  const { count, events } = await getLocalPreviewPrivateGet('/v1/events')
  assert.equal(count, events.length)
  assert.deepEqual(events.filter(isSheetEvent).map(({ id }) => id), ['preview-sheet-success', 'preview-sheet-issues'])
  assert.deepEqual(
    events.filter((event) => !isSheetEvent(event)).map(({ id }) => id),
    ['preview-form-001', 'preview-file-002', 'preview-form-003', 'preview-file-004', 'preview-form-005', 'preview-file-006'],
  )
})

test('주소에 sheetPreview=all 이 있을 때만 나머지 경우의 시트 카드가 목록에 더해진다', () => {
  const usual = getLocalPreviewEvents('').map(({ id }) => id)
  for (const search of ['?sheetPreview=', '?sheetPreview=1', '?other=all']) {
    assert.deepEqual(getLocalPreviewEvents(search).map(({ id }) => id), usual, search)
  }

  const all = getLocalPreviewEvents('?sheetPreview=all')
  assert.deepEqual(all.filter((event) => !isSheetEvent(event)).map(({ id }) => id), usual.slice(2))
  assert.deepEqual(all.filter(isSheetEvent).map(({ id }) => id), [
    'preview-sheet-success',
    'preview-sheet-issues',
    'preview-sheet-many-issues',
    'preview-sheet-column-missing',
    'preview-sheet-tab-missing',
    'preview-sheet-not-found',
    'preview-sheet-reconnect',
    'preview-sheet-content-error',
    'preview-sheet-conflict',
    'preview-sheet-google-error',
    'preview-sheet-no-response',
    'preview-sheet-no-response-synced',
    'preview-sheet-server-error',
    'preview-sheet-server-error-bare',
  ])
})

test('시트 페이지는 목록에 없는 경우까지 모두 상세와 공개 조회를 볼 수 있다', async () => {
  for (const listed of getLocalPreviewEvents('?sheetPreview=all').filter(isSheetEvent)) {
    assert.equal(listed.eventType, 'FILE', listed.id)
    assert.equal(typeof listed.sheetTabId, 'number', listed.id)
    assert.ok(listed.sheetTabName && listed.fileName, listed.id)
    assert.match(listed.sheetSyncedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/, listed.id)

    const detail = await getDetail(listed.id)
    for (const [key, value] of Object.entries(listed)) assert.deepEqual(detail[key], value, `${listed.id} ${key}`)
    assert.ok(detail.searchColumns.length > 0 && detail.displayColumns.length > 0, listed.id)

    const summary = await getLocalPreviewPublicGet(`/v1/events/${listed.id}/summary`)
    assert.deepEqual(summary.data.searchColumns, detail.searchColumns)
    const found = await getLocalPreviewPublicGet(searchUrl(listed.id, { 이름: '조성찬', 학번: '24' }))
    assert.deepEqual(Object.keys(found.data.answers), [...detail.searchColumns, ...detail.displayColumns])
  }
})

test('시트 페이지도 이름 수정과 종료가 되고 파일 교체는 되지 않는다', async () => {
  assert.deepEqual(await getLocalPreviewPrivatePatch('/v1/events/preview-sheet-success/title'), { success: true })
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/preview-sheet-success/close'), { success: true })
  await assert.rejects(
    getLocalPreviewPrivatePut('/v1/events/preview-sheet-success/file'),
    /로컬 미리보기 응답이 없는 요청/,
  )
})

test('반영에 성공하면 결과를 돌려주고 목록과 상세의 인원과 반영 시각이 바뀐다', async () => {
  const before = await getDetail('preview-sheet-success')
  const { success, data } = await sync('success')
  assert.equal(success, true)
  assert.deepEqual(data, {
    eventId: 'preview-sheet-success',
    rowCount: 250,
    sheetSyncedAt: data.sheetSyncedAt,
    fileName: before.fileName,
    sheetTabName: before.sheetTabName,
    missingRowCount: 0,
    missingColumns: [],
    missingRows: [],
    duplicateGroupCount: 0,
    duplicateGroups: [],
  })
  assert.ok(data.sheetSyncedAt > before.sheetSyncedAt)

  const detail = await getDetail('preview-sheet-success')
  const listed = getLocalPreviewEvents().find(({ id }) => id === 'preview-sheet-success')
  for (const event of [detail, listed]) {
    assert.equal(event.count, 250)
    assert.equal(event.sheetSyncedAt, data.sheetSyncedAt)
  }
})

test('확인할 행은 개수와 함께 10개까지만 돌려준다', async () => {
  const { data: issues } = await sync('issues')
  assert.deepEqual(issues.missingRows, [
    { rowNumber: 17, columns: ['학번'] },
    { rowNumber: 42, columns: ['학번'] },
  ])
  assert.deepEqual(issues.missingColumns, ['학번'])
  assert.equal(issues.missingRowCount, 2)
  assert.deepEqual(issues.duplicateGroups, [{ rowNumbers: [8, 31] }])
  assert.equal(issues.duplicateGroupCount, 1)

  const { data: many } = await sync('many-issues')
  assert.equal(many.missingRowCount, 36)
  assert.equal(many.missingRows.length, 10)
  assert.deepEqual(many.missingRows.slice(0, 2).map(({ rowNumber }) => rowNumber), [17, 42])
  assert.equal(many.duplicateGroupCount, 6)
  assert.equal(many.duplicateGroups.length, 6)
  assert.deepEqual(many.duplicateGroups[0].rowNumbers, [8, 31])
})

test('반영 실패는 페이지 ID 로 고르고 서버와 같은 상태 코드와 오류 코드를 준다', async () => {
  const failures = {
    'column-missing': [400, 'EVENT-400'],
    'tab-missing': [404, 'SHEET-404-TAB'],
    'not-found': [404, 'SHEET-404'],
    reconnect: [502, 'GOOGLE-400'],
    'content-error': [400, 'EVENT-400'],
    conflict: [409, 'EVENT-409'],
    'google-error': [502, 'GOOGLE-500'],
    'server-error': [500, 'COMMON-500'],
  }
  for (const [name, [status, errorCode]] of Object.entries(failures)) {
    const before = await getDetail(`preview-sheet-${name}`)
    const error = await catchError(sync(name))
    assert.equal(error.response.status, status, name)
    assert.equal(error.response.data.success, false, name)
    assert.equal(error.response.data.error.errorCode, errorCode, name)
    assert.equal(error.message, error.response.data.error.errorMessage, name)
    assert.equal(isResultUnknownError(error), false, name)

    // 다른 반영이 먼저 끝난 경우에만 최신 정보를 불러오면 반영 시각이 바뀌어 있다.
    const { sheetSyncedAt } = await getDetail(`preview-sheet-${name}`)
    assert.equal(sheetSyncedAt !== before.sheetSyncedAt, name === 'conflict', name)
  }
})

test('success 가 없는 500 본문도 고를 수 있다', async () => {
  const { message, response } = await catchError(sync('server-error-bare'))
  assert.equal(response.status, 500)
  assert.deepEqual(Object.keys(response.data), ['errorCode', 'errorMessage'])
  // createApiClient 는 success: false 인 본문의 문구만 오류 문구로 옮긴다.
  assert.equal(message, 'Request failed with status code 500')
})

test('응답 없음은 반영 시각이 그대로인 것과 바뀌는 것 2가지다', async () => {
  for (const [name, isSynced] of [['no-response', false], ['no-response-synced', true]]) {
    const before = await getDetail(`preview-sheet-${name}`)
    assert.equal(isResultUnknownError(await catchError(sync(name))), true, name)
    const { sheetSyncedAt } = await getDetail(`preview-sheet-${name}`)
    assert.equal(sheetSyncedAt !== before.sheetSyncedAt, isSynced, name)
  }
})

test('샘플에 없는 페이지와 파일로 만든 페이지는 시트 반영과 다시 고르기를 할 수 없다', async () => {
  for (const id of ['preview-sheet-999', 'preview-file-002']) {
    await assert.rejects(
      getLocalPreviewPrivatePost(`/v1/events/${id}/sheet/sync`, undefined, {}, NO_DELAY),
      /로컬 미리보기 응답이 없는 요청/,
    )
    await assert.rejects(
      getLocalPreviewPrivatePut(`/v1/events/${id}/sheet`, {}, NO_DELAY),
      /로컬 미리보기 응답이 없는 요청/,
    )
  }
})

test('선택 창에 쓸 토큰과 시트로 만들기의 성공을 돌려준다', async () => {
  const token = await getLocalPreviewPrivatePost('/v1/sheets/picker-token', undefined, {}, NO_DELAY)
  assert.deepEqual(Object.keys(token.data), ['accessToken', 'expiresInSeconds', 'appId', 'apiKey'])
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/sheet', {}, {}, NO_DELAY), { success: true, data: {} })
})

test('시트의 탭 목록과 고른 탭의 명단, 빈 탭, 표 제목이 있는 탭을 읽는다', async () => {
  const { data } = await readTabs('success')
  assert.equal(data.spreadsheetName, '2026-2 학생회비 납부 명단')
  assert.deepEqual(data.tabs.map(({ title }) => title), ['납부 확인', '환불 요청', '회비 사용 내역'])
  for (const tab of data.tabs) assert.deepEqual(Object.keys(tab), ['sheetId', 'title'])

  const [roster, empty, titled] = await Promise.all(data.tabs.map(({ sheetId }) => readRows('success', sheetId)))
  assert.equal(roster.data.spreadsheetName, data.spreadsheetName)
  assert.equal(roster.data.tabTitle, '납부 확인')
  // 1행은 항목 이름, 그 아래 248명
  assert.equal(roster.data.rows.length, 249)
  const { searchColumns, displayColumns } = await getDetail('preview-sheet-success')
  for (const column of [...searchColumns, ...displayColumns]) assert.ok(roster.data.rows[0].includes(column), column)
  assert.deepEqual(empty.data.rows, [])
  assert.equal(titled.data.rows[0].length, 1)
  assert.deepEqual(titled.data.rows[1], [])

  assert.equal((await readTabs('issues')).data.tabs.length, 1)
})

test('시트가 원인인 실패는 시트를 읽을 때도 같은 상태다', async () => {
  for (const name of ['not-found', 'reconnect', 'google-error']) {
    const { response } = await catchError(sync(name))
    assert.deepEqual((await catchError(readTabs(name))).response, response, name)
    assert.deepEqual((await catchError(readRows(name, 0))).response, response, name)
  }

  // 저장된 탭이 시트에 없다
  const saved = await getDetail('preview-sheet-tab-missing')
  assert.ok((await readTabs('tab-missing')).data.tabs.every(({ sheetId }) => sheetId !== saved.sheetTabId))
  const tabError = await catchError(readRows('tab-missing', saved.sheetTabId))
  assert.equal(tabError.response.data.error.errorCode, 'SHEET-404-TAB')

  // 저장된 항목 이름이 1행에 없다
  const columnMissing = await readRows('column-missing', 0)
  assert.ok(!columnMissing.data.rows[0].includes('납부 여부'))

  // 3번째 열의 이름이 비어 있다
  assert.equal((await readRows('content-error', 0)).data.rows[0][2], '')

  assert.equal((await catchError(readTabs('unknown'))).response.data.error.errorCode, 'SHEET-404')
})

test('시트를 다시 고르면 새 시트와 항목이 목록과 상세에 반영된다', async () => {
  const { success, data } = await relink('tab-missing', {
    spreadsheetId: 'preview-spreadsheet-issues',
    sheetId: 0,
    searchColumns: ['학번'],
    displayColumns: ['납부 여부'],
  })
  assert.equal(success, true)
  assert.equal(data.eventId, 'preview-sheet-tab-missing')
  assert.equal(data.fileName, '2026-2 MT 신청자 명단')

  const detail = await getDetail('preview-sheet-tab-missing')
  assert.equal(detail.sheetSpreadsheetId, 'preview-spreadsheet-issues')
  assert.equal(detail.sheetTabId, 0)
  assert.equal(detail.sheetTabName, data.sheetTabName)
  assert.equal(detail.fileName, data.fileName)
  assert.equal(detail.sheetSyncedAt, data.sheetSyncedAt)
  assert.deepEqual(detail.searchColumns, ['학번'])
  assert.deepEqual(detail.displayColumns, ['납부 여부'])
  const listed = getLocalPreviewEvents('?sheetPreview=all').find(({ id }) => id === 'preview-sheet-tab-missing')
  assert.equal(listed.fileName, data.fileName)
})

test('다시 고르기는 고른 시트를 읽지 못하거나 페이지의 저장이 실패하면 오류를 준다', async () => {
  const selection = {
    spreadsheetId: 'preview-spreadsheet-success',
    sheetId: 0,
    searchColumns: ['학번'],
    displayColumns: ['납부 여부'],
  }
  const unreadable = await catchError(
    relink('success', { ...selection, spreadsheetId: 'preview-spreadsheet-reconnect' }),
  )
  assert.equal(unreadable.response.data.error.errorCode, 'GOOGLE-400')
  const conflict = await catchError(relink('conflict', selection))
  assert.equal(conflict.response.data.error.errorCode, 'EVENT-409')
  assert.equal(isResultUnknownError(await catchError(relink('no-response', selection))), true)
})
