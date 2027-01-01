// node --test 로 실행한다. module.registerHooks 를 쓰므로 Node 22.15 이상이 필요하다.
// 화면이 부르는 localPreview.js 를 거쳐 검사한다. localPreview.js 는 개발 모드에서만 시트 데이터를 불러오는데
// node --test 에는 import.meta.env 가 없으므로, 불러올 때 개발 모드로 바꿔 끼운다.
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { isResultUnknownError } from '../apis/requestTimeout.js'
import { findDuplicateLookupKeys } from '../utils/csvDuplicateKeys.js'
import { findUnsearchableRows } from '../utils/csvUnsearchableRows.js'
import { toSheetDataset } from '../utils/sheetDataset.js'

registerHooks({
  // ApiClient 는 Node 에서 불러올 수 없다. 미리보기에서는 쓰이지 않아야 하므로 빈 객체로 바꾼다.
  resolve: (specifier, context, nextResolve) =>
    specifier.endsWith('/apis/ApiClient.js')
      ? { url: 'data:text/javascript,export default {}', shortCircuit: true }
      : nextResolve(specifier, context),
  load: (url, context, nextLoad) => {
    const loaded = nextLoad(url, context)
    if (!url.endsWith('/mocks/localPreview.js')) return loaded
    return { ...loaded, source: String(loaded.source).replace('import.meta.env?.DEV', 'true') }
  },
})

const {
  getLocalPreviewPrivateGet,
  getLocalPreviewPrivatePatch,
  getLocalPreviewPrivatePost,
  getLocalPreviewPrivatePut,
  getLocalPreviewPublicGet,
} = await import('./localPreview.js')

afterEach(() => {
  delete globalThis.location
})

const searchUrl = (id, values) => `/v1/events/${id}/search?${new URLSearchParams(values)}`
// 화면 주소의 쿼리 문자열이 search 일 때의 목록
const getEvents = async (search = '') => {
  globalThis.location = { search }
  return (await getLocalPreviewPrivateGet('/v1/events')).events
}
const NO_DELAY = { delayMs: 0 }
const isSheetEvent = (event) => Boolean(event.sheetSpreadsheetId)
const getDetail = async (id) => (await getLocalPreviewPrivateGet(`/v1/events/${id}`)).data
const sync = (name) =>
  getLocalPreviewPrivatePost(`/v1/events/preview-sheet-${name}/sheet/sync`, undefined, {}, NO_DELAY)
const relink = (name, data) =>
  getLocalPreviewPrivatePut(`/v1/events/preview-sheet-${name}/sheet`, data, NO_DELAY)
const readTabs = (name) =>
  getLocalPreviewPrivatePost(
    '/v1/sheets/tabs',
    { spreadsheetId: `preview-spreadsheet-${name}` },
    {},
    NO_DELAY,
  )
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
  // 처음에는 반영 버튼을 눌러 볼 수 있게 잠그지 않는다.
  assert.deepEqual(
    events
      .filter(isSheetEvent)
      .map(({ id, sheetSyncRetryAfterSeconds }) => [id, sheetSyncRetryAfterSeconds]),
    [
      ['preview-sheet-success', null],
      ['preview-sheet-issues', null],
    ],
  )
  assert.deepEqual(
    events.filter((event) => !isSheetEvent(event)).map(({ id }) => id),
    [
      'preview-form-001',
      'preview-file-002',
      'preview-form-003',
      'preview-file-004',
      'preview-form-005',
      'preview-file-006',
    ],
  )
})

test('주소에 sheetPreview=all 이 있을 때만 나머지 경우의 시트 카드가 목록에 더해진다', async () => {
  const usual = (await getEvents()).map(({ id }) => id)
  for (const search of ['?sheetPreview=', '?sheetPreview=1', '?other=all']) {
    assert.deepEqual(
      (await getEvents(search)).map(({ id }) => id),
      usual,
      search,
    )
  }

  const all = await getEvents('?sheetPreview=all')
  assert.deepEqual(
    all.filter((event) => !isSheetEvent(event)).map(({ id }) => id),
    usual.slice(2),
  )
  assert.deepEqual(
    all.filter(isSheetEvent).map(({ id }) => id),
    [
      'preview-sheet-success',
      'preview-sheet-issues',
      'preview-sheet-same-content',
      'preview-sheet-too-soon',
      'preview-sheet-locked',
      'preview-sheet-many-issues',
      'preview-sheet-large-group',
      'preview-sheet-long-names',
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
      'preview-sheet-permission',
      'preview-sheet-office-file',
      'preview-sheet-too-large',
    ],
  )
})

test('시트 페이지는 목록에 없는 경우까지 모두 상세와 공개 조회를 볼 수 있다', async () => {
  for (const listed of (await getEvents('?sheetPreview=all')).filter(isSheetEvent)) {
    assert.equal(listed.eventType, 'FILE', listed.id)
    assert.equal(typeof listed.sheetTabId, 'number', listed.id)
    assert.ok(listed.sheetTabName && listed.fileName, listed.id)
    assert.match(listed.sheetSyncedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/, listed.id)

    // 남은 초는 목록과 상세를 읽는 사이에 줄 수 있어 따로 본다.
    const { sheetSyncRetryAfterSeconds: _seconds, ...fields } = listed
    const detail = await getDetail(listed.id)
    for (const [key, value] of Object.entries(fields))
      assert.deepEqual(detail[key], value, `${listed.id} ${key}`)
    assert.ok(detail.searchColumns.length > 0 && detail.displayColumns.length > 0, listed.id)

    const summary = await getLocalPreviewPublicGet(`/v1/events/${listed.id}/summary`)
    assert.deepEqual(summary.data.searchColumns, detail.searchColumns)
    assert.deepEqual(summary.data.searchPlaceholders, detail.searchPlaceholders)
    const found = await getLocalPreviewPublicGet(
      searchUrl(listed.id, { 이름: '조성찬', 학번: '24' }),
    )
    assert.deepEqual(Object.keys(found.data.answers), [
      ...detail.searchColumns,
      ...detail.displayColumns,
    ])
  }
})

test('시트 페이지도 이름과 입력 예시 수정, 종료가 되고 파일 교체는 되지 않는다', async () => {
  assert.deepEqual(
    await getLocalPreviewPrivatePatch('/v1/events/preview-sheet-success/search-placeholders'),
    { success: true },
  )
  assert.deepEqual(await getLocalPreviewPrivatePatch('/v1/events/preview-sheet-success/title'), {
    success: true,
  })
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/preview-sheet-success/close'), {
    success: true,
  })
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
    changed: true,
  })
  assert.ok(data.sheetSyncedAt > before.sheetSyncedAt)

  const detail = await getDetail('preview-sheet-success')
  const listed = (await getEvents()).find(({ id }) => id === 'preview-sheet-success')
  for (const event of [detail, listed]) {
    assert.equal(event.count, 250)
    assert.equal(event.sheetSyncedAt, data.sheetSyncedAt)
  }
})

test('same-content 는 changed: false 로 답하고 인원은 그대로, 반영 시각만 바뀐다', async () => {
  const before = await getDetail('preview-sheet-same-content')
  const { success, data } = await sync('same-content')
  assert.deepEqual([success, data.changed, data.rowCount], [true, false, before.count])

  const { count, sheetSyncedAt } = await getDetail('preview-sheet-same-content')
  assert.equal(count, before.count)
  assert.equal(sheetSyncedAt, data.sheetSyncedAt)
  assert.ok(sheetSyncedAt > before.sheetSyncedAt)
})

test('그 밖의 성공은 changed: true 다', async () => {
  for (const name of ['success', 'issues', 'many-issues', 'large-group', 'long-names']) {
    assert.equal((await sync(name)).data.changed, true, name)
  }
})

test('too-soon 은 429 와 남은 초를 주고 다시 고르기의 저장은 받는다', async () => {
  const before = await getDetail('preview-sheet-too-soon')
  const { message, response } = await catchError(sync('too-soon'))
  assert.equal(response.status, 429)
  assert.deepEqual(response.data, {
    success: false,
    error: {
      errorCode: 'SHEET-429',
      errorMessage: '방금 반영했습니다. 30초가 지난 뒤에 다시 눌러 주세요.',
      retryAfterSeconds: 12,
    },
  })
  assert.equal(message, response.data.error.errorMessage)
  assert.deepEqual(await getDetail('preview-sheet-too-soon'), before)

  const { success, data } = await relink('too-soon', {
    spreadsheetId: 'preview-spreadsheet-too-soon',
    sheetId: 0,
    searchColumns: ['이름'],
    displayColumns: null,
  })
  assert.deepEqual([success, data.changed], [true, true])
})

// 새로고침한 때의 24초부터 줄어든다. 시계를 직접 돌려 그 앞뒤를 본다.
test('locked 는 목록과 상세가 서버처럼 남은 초를 주고 30초가 지나면 주지 않는다', async (t) => {
  const { sheetSyncedAt } = await getDetail('preview-sheet-locked')
  t.mock.timers.enable({ apis: ['Date'], now: new Date(sheetSyncedAt).getTime() + 6000 })
  const getSeconds = async () => {
    const listed = (await getEvents('?sheetPreview=all')).find(
      ({ id }) => id === 'preview-sheet-locked',
    )
    const detail = await getDetail('preview-sheet-locked')
    assert.equal(detail.sheetSyncRetryAfterSeconds, listed.sheetSyncRetryAfterSeconds)
    return detail.sheetSyncRetryAfterSeconds
  }
  assert.equal(await getSeconds(), 24)
  t.mock.timers.tick(1)
  assert.equal(await getSeconds(), 24)
  t.mock.timers.tick(23_998)
  assert.equal(await getSeconds(), 1)
  t.mock.timers.tick(1)
  assert.equal(await getSeconds(), null)

  // 공개 조회에는 없는 값이다.
  const { data } = await getLocalPreviewPublicGet('/v1/events/preview-sheet-locked/summary')
  assert.equal('sheetSyncRetryAfterSeconds' in data, false)
})

test('반영하고 나면 목록과 상세가 남은 초를 준다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 60_000 })
  for (const name of ['success', 'issues']) {
    const id = `preview-sheet-${name}`
    const getSeconds = async () => {
      const listed = (await getEvents()).find((event) => event.id === id)
      return [listed, await getDetail(id)].map((event) => event.sheetSyncRetryAfterSeconds)
    }
    assert.deepEqual(await getSeconds(), [null, null], name)
    await sync(name)
    for (const seconds of await getSeconds()) assert.ok(seconds >= 29 && seconds <= 30, name)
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
  assert.deepEqual(issues.duplicateGroups, [{ rowNumbers: [8, 31], rowCount: 2 }])
  assert.equal(issues.duplicateGroupCount, 1)

  const { data: many } = await sync('many-issues')
  assert.equal(many.missingRowCount, 36)
  assert.equal(many.missingRows.length, 10)
  assert.deepEqual(
    many.missingRows.slice(0, 2).map(({ rowNumber }) => rowNumber),
    [17, 42],
  )
  assert.equal(many.duplicateGroupCount, 6)
  assert.equal(many.duplicateGroups.length, 6)
  assert.deepEqual(many.duplicateGroups[0].rowNumbers, [8, 31])

  // 한 묶음에 겹친 행이 많으면 행 번호는 10개까지, 전체 개수는 rowCount 로 준다.
  const { data: large } = await sync('large-group')
  assert.equal(large.missingRowCount, 0)
  assert.equal(large.duplicateGroupCount, 1)
  assert.equal(large.duplicateGroups[0].rowNumbers.length, 10)
  assert.equal(large.duplicateGroups[0].rowCount, 15)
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
    permission: [403, 'GOOGLE-403', 'Google 권한이 필요합니다.'],
    'office-file': [400, 'SHEET-400-FILE', 'Google 스프레드시트 형식이 아니라 연결할 수 없습니다.'],
    'too-large': [400, 'SHEET-400-LARGE', '시트가 너무 커서 읽을 수 없습니다.'],
  }
  for (const [name, [status, errorCode, message]] of Object.entries(failures)) {
    const before = await getDetail(`preview-sheet-${name}`)
    const error = await catchError(sync(name))
    assert.equal(error.response.status, status, name)
    assert.equal(error.response.data.success, false, name)
    assert.equal(error.response.data.error.errorCode, errorCode, name)
    assert.equal(error.message, error.response.data.error.errorMessage, name)
    if (message) assert.equal(error.message, message, name)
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
  for (const [name, isSynced] of [
    ['no-response', false],
    ['no-response-synced', true],
  ]) {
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
  const spreadsheetId = 'preview-spreadsheet-success'
  assert.deepEqual(
    await getLocalPreviewPrivatePost('/v1/events/sheet', { spreadsheetId }, {}, NO_DELAY),
    { success: true, data: { eventId: 'preview-sheet-success' } },
  )
})

test('명단은 읽히고 만들기와 다시 고르기의 저장만 실패하는 시트를 고를 수 있다', async () => {
  const cases = [
    ['create-content-error', 400, 'EVENT-400', '시트의 1행에서 ‘학번’ 항목을 찾을 수 없어요.'],
    ['create-tab-missing', 404, 'SHEET-404-TAB', '시트에서 탭을 찾을 수 없습니다.'],
    [
      'create-not-found',
      404,
      'SHEET-404',
      '시트를 열 수 없습니다. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없습니다.',
    ],
    ['create-google-error', 502, 'GOOGLE-500', 'Google API 호출 중 오류가 발생하였습니다.'],
    ['create-too-large', 400, 'SHEET-400-LARGE', '시트가 너무 커서 읽을 수 없습니다.'],
  ]
  for (const [name, status, errorCode, errorMessage] of cases) {
    assert.equal((await readRows(name, 0)).data.rows.length, 249, name)
    const spreadsheetId = `preview-spreadsheet-${name}`
    const { response } = await catchError(
      getLocalPreviewPrivatePost('/v1/events/sheet', { spreadsheetId, sheetId: 0 }, {}, NO_DELAY),
    )
    assert.equal(response.status, status, name)
    assert.deepEqual(response.data, { success: false, error: { errorCode, errorMessage } })

    const relinked = await catchError(
      relink('success', {
        spreadsheetId,
        sheetId: 0,
        searchColumns: ['이름', '학번'],
        displayColumns: [],
      }),
    )
    assert.deepEqual(relinked.response, response, name)
  }
})

test('저장한 항목의 이름이 바뀐 시트를 고를 수 있다', async () => {
  const { spreadsheetName, tabs } = (await readTabs('renamed-columns')).data
  assert.equal(spreadsheetName, '2026-2 학생회비 납부 명단 최종본')
  assert.deepEqual(
    tabs.map(({ title }) => title),
    ['1차 납부', '2차 납부', '환불 요청'],
  )

  const { rows } = (await readRows('renamed-columns', 0)).data
  assert.deepEqual(rows[0], ['이름', '학번 8자리', '납부 여부', '입금일'])
  assert.equal(rows.length, 132)
})

test('시트의 탭 목록과 고른 탭의 명단, 빈 탭, 표 제목이 있는 탭을 읽는다', async () => {
  const { data } = await readTabs('success')
  assert.equal(data.spreadsheetName, '2026-2 학생회비 납부 명단')
  assert.deepEqual(
    data.tabs.map(({ title }) => title),
    ['납부 확인', '환불 요청', '회비 사용 내역'],
  )
  for (const tab of data.tabs) assert.deepEqual(Object.keys(tab), ['sheetId', 'title'])

  const [roster, empty, titled] = await Promise.all(
    data.tabs.map(({ sheetId }) => readRows('success', sheetId)),
  )
  assert.equal(roster.data.spreadsheetName, data.spreadsheetName)
  assert.equal(roster.data.tabTitle, '납부 확인')
  // 1행은 항목 이름, 그 아래 248명
  assert.equal(roster.data.rows.length, 249)
  const { searchColumns, displayColumns } = await getDetail('preview-sheet-success')
  for (const column of [...searchColumns, ...displayColumns])
    assert.ok(roster.data.rows[0].includes(column), column)
  assert.deepEqual(empty.data.rows, [])
  assert.deepEqual(titled.data.rows.slice(0, 2), [['2026-2 학생회비 사용 내역', '', ''], []])

  assert.equal((await readTabs('issues')).data.tabs.length, 1)
})

test('시트가 원인인 실패는 시트를 읽을 때도 같은 상태다', async () => {
  for (const name of [
    'not-found',
    'reconnect',
    'google-error',
    'permission',
    'office-file',
    'too-large',
  ]) {
    const { response } = await catchError(sync(name))
    assert.deepEqual((await catchError(readTabs(name))).response, response, name)
    assert.deepEqual((await catchError(readRows(name, 0))).response, response, name)
  }

  // 저장된 탭이 시트에 없다
  const saved = await getDetail('preview-sheet-tab-missing')
  assert.ok(
    (await readTabs('tab-missing')).data.tabs.every(({ sheetId }) => sheetId !== saved.sheetTabId),
  )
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
  const listed = (await getEvents('?sheetPreview=all')).find(
    ({ id }) => id === 'preview-sheet-tab-missing',
  )
  assert.equal(listed.fileName, data.fileName)
})

test('다시 고르기는 보낸 입력 예시로 통째로 바꾸고, 보내지 않으면 그대로 둔다', async () => {
  const save = async (searchPlaceholders) => {
    await relink('not-found', {
      spreadsheetId: 'preview-spreadsheet-issues',
      sheetId: 0,
      searchColumns: ['학번'],
      searchPlaceholders,
      displayColumns: ['납부 여부'],
    })
    return (await getDetail('preview-sheet-not-found')).searchPlaceholders
  }
  assert.deepEqual(await save({ 학번: '숫자만' }), { 학번: '숫자만' })
  assert.deepEqual(await save(undefined), { 학번: '숫자만' })
  assert.deepEqual(await save({}), {})
})

test('다시 골라 저장한 답의 확인할 행은 페이지가 아니라 고른 시트를 따른다', async () => {
  const save = async (name, sheetName) =>
    (
      await relink(name, {
        spreadsheetId: `preview-spreadsheet-${sheetName}`,
        sheetId: 0,
        searchColumns: ['이름', '학번'],
        displayColumns: ['납부 여부'],
      })
    ).data

  const many = await save('issues', 'many-issues')
  assert.equal(many.rowCount, 214)
  assert.equal(many.missingRowCount, 36)
  const none = await save('issues', 'success')
  assert.equal(none.missingRowCount, 0)
  assert.equal(none.duplicateGroupCount, 0)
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

test('확인할 행이 있는 시트는 읽은 내용도 반영의 답과 같다', async () => {
  for (const [name, savedCount] of [
    ['issues', 250],
    ['many-issues', 214],
  ]) {
    const { searchColumns } = await getDetail(`preview-sheet-${name}`)
    const { rows } = (await readRows(name, 0)).data
    const dataset = {
      headers: rows[0],
      rows: rows.slice(1).map((cells, index) => ({ rowNumber: index + 2, cells })),
      searchColumns,
    }
    const { searchableCount, missingRows } = findUnsearchableRows(dataset)
    const duplicateGroups = findDuplicateLookupKeys(dataset).map(({ rowNumbers }) => ({
      rowNumbers: rowNumbers.slice(0, 10),
      rowCount: rowNumbers.length,
    }))

    const { data } = await sync(name)
    assert.equal(data.rowCount, savedCount, name)
    assert.equal(searchableCount, savedCount, name)
    assert.equal(data.missingRowCount, missingRows.length, name)
    assert.deepEqual(data.missingRows, missingRows.slice(0, 10), name)
    assert.equal(data.duplicateGroupCount, duplicateGroups.length, name)
    assert.deepEqual(data.duplicateGroups, duplicateGroups, name)
    assert.equal((await getDetail(`preview-sheet-${name}`)).count, savedCount, name)
  }
})

test('읽은 행은 서버처럼 빈 행이 아니면 폭이 모두 같다', async () => {
  for (const name of [
    'success',
    'issues',
    'many-issues',
    'column-missing',
    'content-error',
    'renamed-columns',
  ]) {
    for (const { sheetId, title } of (await readTabs(name)).data.tabs) {
      const { rows } = (await readRows(name, sheetId)).data
      const widths = new Set(rows.map((row) => row.length).filter((width) => width > 0))
      assert.ok(widths.size <= 1, `${name} ${title}`)
    }
  }
})

test('데이터가 30,000행을 넘는 탭과 탭이 7개인 시트는 고를 수만 있고 카드와 페이지는 없다', async () => {
  assert.ok((await readTabs('too-many-rows')).data.tabs.length > 0)
  const { response } = await catchError(readRows('too-many-rows', 0))
  assert.equal(response.status, 400)
  assert.deepEqual(response.data.error, {
    errorCode: 'EVENT-400',
    errorMessage: '명단은 최대 30,000행까지 올릴 수 있습니다.',
  })

  const { tabs } = (await readTabs('many-tabs')).data
  assert.equal(tabs.length, 7)
  assert.equal(new Set(tabs.map(({ sheetId }) => sheetId)).size, 7)
  for (const { sheetId, title } of tabs) {
    assert.equal((await readRows('many-tabs', sheetId)).data.tabTitle, title)
  }

  for (const name of ['too-many-rows', 'many-tabs', 'checkboxes', 'hidden-tabs']) {
    await assert.rejects(getDetail(`preview-sheet-${name}`), /로컬 미리보기 응답이 없는 요청/)
  }
})

test('체크박스를 미리 넣어 둔 시트와 탭을 모두 숨긴 시트를 고를 수 있다', async () => {
  const { spreadsheetName, tabs } = (await readTabs('checkboxes')).data
  assert.equal(spreadsheetName, '2026 신입생 출석부')
  const rowCounts = []
  for (const { sheetId, title } of tabs) {
    const { dataset } = toSheetDataset((await readRows('checkboxes', sheetId)).data.rows, title)
    rowCounts.push([dataset.rowCount, dataset.rows.length])
  }
  assert.deepEqual(rowCounts, [
    [2, 999],
    [3, 1000],
  ])

  assert.deepEqual((await readTabs('hidden-tabs')).data, {
    spreadsheetName: '2026 동아리 명단',
    tabs: [],
  })
})

test('시트 API 여섯 개는 미리보기에서 서버로 가지 않고 미리보기의 답을 받는다', async () => {
  const api = await import('../apis/sheetApi.js')
  const selection = {
    spreadsheetId: 'preview-spreadsheet-success',
    sheetId: 0,
    searchColumns: ['이름', '학번'],
    displayColumns: ['납부 여부'],
  }
  const [token, { tabs }, { rows }, created, synced, relinked] = await Promise.all([
    api.fetchSheetPickerToken(),
    api.fetchSheetTabs(selection.spreadsheetId),
    api.fetchSheetRows(selection.spreadsheetId, 0),
    api.createSheetEvent({ eventTitle: '학생회비 납부 여부 조회', ...selection }),
    api.syncSheet('preview-sheet-success'),
    api.relinkSheet('preview-sheet-success', selection),
  ])
  assert.ok(token.accessToken)
  assert.equal(tabs.length, 3)
  assert.equal(rows.length, 249)
  assert.equal(created.success, true)
  assert.equal(synced.eventId, 'preview-sheet-success')
  assert.equal(relinked.eventId, 'preview-sheet-success')
})

test('선택 창은 구글을 부르지 않고 주소의 sheetPreview 로 고른 가짜 시트를 돌려준다', async () => {
  // document 가 없으므로 구글 스크립트를 붙이려 하면 실패한다.
  const { pickSpreadsheet } = await import('../utils/googlePicker.js')
  const { fetchSheetTabs } = await import('../apis/sheetApi.js')
  const pick = (search) => {
    globalThis.location = { search }
    return pickSpreadsheet({ accessToken: 'preview-picker-token', appId: 'preview', apiKey: null })
  }

  assert.deepEqual(await pick('?sheetPreview=issues'), {
    id: 'preview-spreadsheet-issues',
    name: '2026-2 MT 신청자 명단',
  })
  for (const search of ['', '?sheetPreview=', '?sheetPreview=all', '?other=issues']) {
    assert.deepEqual(
      await pick(search),
      { id: 'preview-spreadsheet-success', name: '2026-2 학생회비 납부 명단' },
      search,
    )
  }

  // 페이지가 없는 시트도 고를 수 있고, 고른 시트의 이름은 탭 목록의 이름과 같다.
  for (const name of ['issues', 'many-tabs', 'too-many-rows']) {
    const picked = await pick(`?sheetPreview=${name}`)
    assert.equal(picked.id, `preview-spreadsheet-${name}`)
    assert.equal((await fetchSheetTabs(picked.id)).spreadsheetName, picked.name)
  }

  // 표에 없는 이름은 찾을 수 없는 시트가 된다.
  const unknown = await pick('?sheetPreview=unknown')
  const error = await catchError(fetchSheetTabs(unknown.id))
  assert.equal(error.response.data.error.errorCode, 'SHEET-404')

  // 화면을 떠나 취소했으면 실제 창을 닫았을 때처럼 고른 것이 없다.
  assert.equal(await pickSpreadsheet({}, AbortSignal.abort()), null)
})
