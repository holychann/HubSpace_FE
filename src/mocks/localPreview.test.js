import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getLocalPreviewPrivateGet,
  getLocalPreviewPrivatePatch,
  getLocalPreviewPrivatePost,
  getLocalPreviewPrivatePut,
  getLocalPreviewPublicGet,
  pickLocalPreviewSpreadsheet,
} from './localPreview.js'
import { getRestoreBlockedReason } from '../pages/closedEventsPage/utils/closedEventRestore.js'
import { formatDate } from '../pages/dashBoardPage/utils/formatStrings.js'
import { getRemainingDays, isBeforeActiveUntil } from '../utils/eventExpiration.js'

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

test('입력 예시가 있는 페이지와 없는 페이지가 모두 있고 상세와 공개 조회의 예시가 같다', async () => {
  const placeholders = []
  for (const id of ['preview-file-002', 'preview-file-004', 'preview-form-001', 'preview-form-005']) {
    const { data } = await getLocalPreviewPrivateGet(`/v1/events/${id}`)
    const summary = await getLocalPreviewPublicGet(`/v1/events/${id}/summary`)
    assert.deepEqual(summary.data.searchPlaceholders, data.searchPlaceholders, id)
    assert.ok(Object.keys(data.searchPlaceholders).every((column) => data.searchColumns.includes(column)), id)
    placeholders.push(data)

    summary.data.searchPlaceholders.이름 = '바꾼 예시'
    const again = await getLocalPreviewPublicGet(`/v1/events/${id}/summary`)
    assert.deepEqual(again.data.searchPlaceholders, data.searchPlaceholders, id)
  }
  const counts = placeholders.map(({ searchPlaceholders }) => Object.keys(searchPlaceholders).length)
  assert.deepEqual(counts, [1, 3, 1, 0])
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

test('로컬 미리보기에서 샘플 이벤트의 이름과 입력 예시 수정, 활성 파일 이벤트 교체는 성공을 돌려준다', async () => {
  for (const id of ['preview-file-002', 'preview-form-001']) {
    assert.deepEqual(await getLocalPreviewPrivatePatch(`/v1/events/${id}/search-placeholders`), { success: true })
  }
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

test('시트 데이터는 개발 모드가 아니면 불러오지 않고, 목록은 시트 카드 없이 돌려준다', async () => {
  // 개발 모드의 동작은 localPreviewSheet.test.js 에서 검사한다.
  for (const request of [
    getLocalPreviewPrivateGet('/v1/events/preview-sheet-success'),
    getLocalPreviewPrivatePost('/v1/sheets/picker-token'),
    getLocalPreviewPrivatePost('/v1/events/sheet', {}),
    getLocalPreviewPrivatePost('/v1/events/preview-sheet-success/sheet/sync'),
    getLocalPreviewPrivatePatch('/v1/events/preview-sheet-success/title'),
    getLocalPreviewPrivatePut('/v1/events/preview-sheet-success/sheet', {}),
    getLocalPreviewPublicGet('/v1/events/preview-sheet-success/summary'),
    pickLocalPreviewSpreadsheet(),
  ]) {
    await assert.rejects(request, /개발 모드에서만/)
  }

  const { count, events } = await getLocalPreviewPrivateGet('/v1/events')
  assert.equal(count, events.length)
  assert.ok(events.every(({ id }) => !id.startsWith('preview-sheet-')))
})
