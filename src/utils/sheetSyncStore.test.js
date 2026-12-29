// node --test 로 실행한다. 시각과 타이머를 넘겨 실제로 기다리지 않는다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { clearEventListCache, getEventListCache, loadEventList } from './eventListCache.js'
import { SYNC_COOLDOWN_MS, SYNC_LOCK_MS, getSyncNotice } from './sheetSync.js'
import { createSheetSyncStore } from './sheetSyncStore.js'

const ID = '812345678901234567'
const KEY = `sheetSyncPending:${ID}`
const BEFORE = '2026-12-24T18:05:12'
const AFTER = '2026-12-28T14:20:12'
const STARTED_AT = Date.parse('2026-12-28T14:20:00+09:00')
const EVENT = {
  id: ID,
  eventTitle: '학생회비 납부 여부 조회',
  count: 248,
  fileName: '2026-2 학생회비 납부 명단',
  sheetSpreadsheetId: 'sheet-a',
  sheetTabId: 0,
  sheetTabName: '납부 확인',
  sheetSyncedAt: BEFORE,
}
// 반영 결과에는 시트와 탭의 ID 가 없고, 상세 조회의 답에는 있다.
const LINK = { sheetSpreadsheetId: EVENT.sheetSpreadsheetId, sheetTabId: EVENT.sheetTabId }
const SHEET = {
  count: 250,
  fileName: '2026-2 학생회비 최종 명단',
  sheetTabName: '최종 확인',
  sheetSyncedAt: AFTER,
}
const RESULT = {
  eventId: ID,
  rowCount: 250,
  sheetSyncedAt: AFTER,
  fileName: SHEET.fileName,
  sheetTabName: SHEET.sheetTabName,
  missingRowCount: 0,
  missingColumns: [],
  missingRows: [],
  duplicateGroupCount: 0,
  duplicateGroups: [],
}
const SYNCED_STATE = { status: 'success', sheet: SHEET, isSameContent: false }
// 시각을 옮기지 않고 바로 답을 받았을 때
const LOCKED_STATE = { ...SYNCED_STATE, cooldownUntil: STARTED_AT + SYNC_COOLDOWN_MS }
// 확인할 행이 있는 답
const ISSUES_RESULT = {
  ...RESULT,
  missingRowCount: 1,
  missingColumns: ['학번'],
  missingRows: [{ rowNumber: 17, columns: ['학번'] }],
}
const serverError = (status, errorCode, extra = {}) =>
  Object.assign(new Error('서버 문구'), {
    isAxiosError: true,
    response: {
      status,
      data: { success: false, error: { errorCode, errorMessage: '서버 문구', ...extra } },
    },
  })
const tooSoonError = (retryAfterSeconds) => serverError(429, 'SHEET-429', { retryAfterSeconds })
const noResponse = () => Object.assign(new Error('Network Error'), { isAxiosError: true })

const createStorage = () => {
  const store = new Map()
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }
}
// 끝내는 함수를 calls 에 남기는 요청
const createRequest = () => {
  const calls = []
  const request = (id, body) =>
    new Promise((resolve, reject) => calls.push({ id, body, resolve, reject }))
  return { calls, request }
}
const flush = () => new Promise((resolve) => setTimeout(resolve))

const setup = ({ storage = createStorage() } = {}) => {
  const clock = { now: STARTED_AT }
  const session = { id: 'session-a' }
  const timers = []
  const sync = createRequest()
  const relink = createRequest()
  const read = createRequest()
  const store = createSheetSyncStore({
    getSessionId: () => session.id,
    syncSheet: sync.request,
    relinkSheet: relink.request,
    fetchEvent: read.request,
    storage,
    now: () => clock.now,
    setTimer: (callback, ms) => timers.push({ callback, at: clock.now + ms }),
  })
  // 시각을 옮기고 그사이 끝난 타이머를 부른다.
  const advance = async (ms) => {
    clock.now += ms
    for (const timer of timers.splice(0)) {
      if (timer.at <= clock.now) timer.callback()
      else timers.push(timer)
    }
    await flush()
  }
  // 마지막으로 보낸 요청의 답
  const answer = async ({ calls }, method, value) => {
    calls.at(-1)[method](value)
    await flush()
  }
  return {
    store,
    storage,
    clock,
    session,
    advance,
    syncCalls: sync.calls,
    relinkCalls: relink.calls,
    readCalls: read.calls,
    getStatus: () => store.getState(ID).status,
    answerSync: (method, value) => answer(sync, method, value),
    answerRelink: (method, value) => answer(relink, method, value),
    answerRead: (method, value) => answer(read, method, value),
  }
}
// 누르고 seconds 초 뒤에 응답이 끊긴 때까지
const setupUnknown = async (seconds = 0) => {
  const context = setup()
  context.store.sync(ID, BEFORE)
  await context.advance(seconds * 1000)
  await context.answerSync('reject', noResponse())
  assert.equal(context.getStatus(), 'unknown')
  return context
}

beforeEach(() => clearEventListCache())

test('누르면_반영_중이_되고_끝나면_결과가_남는다', async () => {
  const { store, answerSync, syncCalls, advance } = setup()
  const seen = [store.getState(ID).status]
  const unsubscribe = store.subscribe(() => seen.push(store.getState(ID).status))

  store.sync(ID, BEFORE)
  assert.deepEqual(
    syncCalls.map(({ id }) => id),
    [ID],
  )
  await answerSync('resolve', RESULT)
  assert.deepEqual(seen, ['idle', 'syncing', 'success'])
  assert.deepEqual(store.getState(ID), LOCKED_STATE)

  // 화면을 떠났다 돌아온 것처럼 다시 구독해도 남아 있다.
  unsubscribe()
  await advance(SYNC_COOLDOWN_MS)
  store.sync(ID, AFTER)
  assert.equal(seen.length, 3)
  assert.equal(store.getState(ID).status, 'syncing')
})

test('반영_중에는_다시_부르지_않는다', async () => {
  const { store, syncCalls, answerSync, getStatus } = setup()
  store.sync(ID, BEFORE)
  store.sync(ID, BEFORE)
  assert.equal(syncCalls.length, 1)

  // 다른 페이지는 함께 반영한다.
  store.sync('2', BEFORE)
  assert.deepEqual(
    syncCalls.map(({ id }) => id),
    [ID, '2'],
  )
  assert.equal(getStatus(), 'syncing')

  await answerSync('reject', serverError(502, 'GOOGLE-500'))
  assert.equal(store.getState('2').status, 'failed')
  assert.equal(getStatus(), 'syncing')
})

test('결과를_모르면_누른_시각을_기억한다', async () => {
  const { store, storage, syncCalls } = await setupUnknown(65)
  assert.deepEqual(
    [...storage.store],
    [[KEY, JSON.stringify({ startedAt: STARTED_AT, syncedAtBefore: BEFORE })]],
  )
  store.sync(ID, BEFORE)
  assert.equal(syncCalls.length, 1)
})

test('답을_기다리다_화면을_새로_열어도_누른_시각이_남아_있다', () => {
  const { store, storage } = setup()
  store.sync(ID, BEFORE)
  assert.equal(setup({ storage }).getStatus(), 'unknown')
})

test('새로_열어도_2분_전에는_잠겨_있다', async () => {
  const { storage } = await setupUnknown()
  const reopened = setup({ storage })
  assert.equal(reopened.getStatus(), 'unknown')
  // 화면이 바뀌지 않은 것으로 보도록 늘 같은 객체를 돌려준다.
  assert.equal(reopened.store.getState(ID), reopened.store.getState(ID))
  assert.equal(reopened.store.getState('2'), reopened.store.getState('2'))
  reopened.store.sync(ID, BEFORE)
  assert.equal(reopened.syncCalls.length, 0)

  // 새로 연 화면에서도 2분이 지나면 한 번 더 읽고 버튼을 켠다.
  await reopened.advance(SYNC_LOCK_MS)
  assert.equal(reopened.getStatus(), 'checking')
  await reopened.answerRead('resolve', EVENT)
  assert.equal(reopened.getStatus(), 'reenabled')
})

test('2분이_지난_뒤에_새로_열면_잠겨_있지_않다', async () => {
  const { storage } = await setupUnknown()
  const reopened = setup({ storage })
  reopened.clock.now += SYNC_LOCK_MS
  assert.equal(reopened.getStatus(), 'idle')
})

test('이미_열어_둔_다른_탭에서도_겹쳐_보내지_않는다', async () => {
  const other = setup()
  assert.equal(other.getStatus(), 'idle')
  setup({ storage: other.storage }).store.sync(ID, BEFORE)

  other.store.sync(ID, BEFORE)
  assert.equal(other.syncCalls.length, 0)
  assert.equal(other.getStatus(), 'unknown')
})

test('시각이_바뀌었으면_성공으로_바꾸고_기록을_지운다', async () => {
  const { store, storage, readCalls, answerRead, advance } = await setupUnknown(65)
  await loadEventList(async () => ({ events: [EVENT], count: 1 }))

  store.check(ID)
  assert.equal(store.getState(ID).status, 'checking')
  // 확인하는 중에는 다시 읽지 않는다.
  store.check(ID)
  assert.deepEqual(
    readCalls.map(({ id }) => id),
    [ID],
  )

  await answerRead('resolve', { ...EVENT, ...SHEET })
  assert.deepEqual(store.getState(ID), {
    status: 'success',
    sheet: { ...SHEET, ...LINK },
    isIssuesUnknown: true,
  })
  assert.equal(storage.store.size, 0)
  assert.deepEqual(getEventListCache().events, [{ ...EVENT, ...SHEET }])

  // 앞서 걸어 둔 타이머가 끝나도 다시 읽지 않는다.
  await advance(SYNC_LOCK_MS)
  assert.equal(readCalls.length, 1)
  assert.equal(store.getState(ID).status, 'success')
})

test('시각이_그대로면_남은_초를_알린다', async () => {
  const { store, storage, clock, answerRead } = await setupUnknown(65)
  store.check(ID)
  await answerRead('resolve', EVENT)

  assert.equal(store.getState(ID).status, 'unchanged')
  assert.equal(storage.store.size, 1)
  const getCountdown = () => getSyncNotice(store.getState(ID), EVENT, clock.now).lines[1].strong
  assert.equal(getCountdown(), '55초 뒤')
  clock.now += 15 * 1000
  assert.equal(getCountdown(), '40초 뒤')

  // 기다리는 동안에도 다시 확인할 수 있다.
  store.check(ID)
  await answerRead('resolve', { ...EVENT, ...SHEET })
  assert.equal(store.getState(ID).status, 'success')
})

test('2분이_지나면_한_번_더_읽고_버튼을_켠다', async () => {
  const { store, storage, getStatus, readCalls, answerRead, advance } = await setupUnknown(65)
  store.check(ID)
  await answerRead('resolve', EVENT)
  await advance(54 * 1000)
  assert.equal(getStatus(), 'unchanged')

  await advance(1000)
  assert.equal(getStatus(), 'checking')
  assert.equal(readCalls.length, 2)
  await answerRead('resolve', EVENT)
  assert.equal(getStatus(), 'reenabled')
  assert.equal(storage.store.size, 0)

  await advance(SYNC_LOCK_MS)
  assert.equal(readCalls.length, 2)
  store.sync(ID, BEFORE)
  assert.equal(getStatus(), 'syncing')
})

test('2분_뒤에_읽은_시각이_바뀌었으면_성공이다', async () => {
  const { getStatus, answerRead, advance } = await setupUnknown()
  await advance(SYNC_LOCK_MS)
  await answerRead('resolve', { ...EVENT, ...SHEET })
  assert.equal(getStatus(), 'success')
})

test('시각을_읽지_못하면_결과를_모르는_채로_둔다', async () => {
  const { store, storage, getStatus, readCalls, answerRead, advance } = await setupUnknown()
  store.check(ID)
  await answerRead('reject', noResponse())
  assert.equal(getStatus(), 'unknown')
  // 시각이 없는 답을 시각이 바뀐 것으로 보지 않는다.
  store.check(ID)
  await answerRead('resolve', { id: ID, count: 250 })
  assert.equal(getStatus(), 'unknown')
  assert.equal(storage.store.size, 1)

  // 2분 뒤에 한 번 더 읽는 것도 실패하면 버튼을 켜지 않고, 저절로 되풀이하지도 않는다.
  await advance(SYNC_LOCK_MS)
  await answerRead('reject', serverError(500, 'COMMON-500'))
  await advance(SYNC_LOCK_MS)
  assert.equal(getStatus(), 'unknown')
  assert.equal(readCalls.length, 3)

  // 2분이 이미 지났으므로 시각이 그대로면 기다리지 않고 켠다.
  store.check(ID)
  await answerRead('resolve', EVENT)
  assert.equal(getStatus(), 'reenabled')
})

test('2분이_지나기_전에_보낸_읽기로는_버튼을_켜지_않는다', async () => {
  for (const [method, value] of [
    ['resolve', EVENT],
    ['reject', noResponse()],
  ]) {
    const { store, getStatus, readCalls, answerRead, advance } = await setupUnknown(115)
    store.check(ID)
    // 답을 기다리는 사이에 2분이 지났다. 그 뒤에 한 번 더 읽는다.
    await advance(10 * 1000)
    await answerRead(method, value)
    assert.notEqual(getStatus(), 'reenabled')
    await advance(0)
    assert.equal(getStatus(), 'checking')
    assert.equal(readCalls.length, 2)
    await answerRead('resolve', EVENT)
    assert.equal(getStatus(), 'reenabled')
  }
})

test('앞_반영의_타이머는_다음_반영을_건드리지_않는다', async () => {
  const { store, getStatus, readCalls, answerSync, answerRead, advance } = await setupUnknown(10)
  store.check(ID)
  await answerRead('resolve', { ...EVENT, ...SHEET })

  // 누른 지 100초에 다시 눌렀는데 또 끊겼다. 앞 반영의 2분이 끝나도 읽지 않는다.
  await advance(90 * 1000)
  store.sync(ID, AFTER)
  await answerSync('reject', noResponse())
  await advance(20 * 1000)
  assert.equal(getStatus(), 'unknown')
  assert.equal(readCalls.length, 1)

  await advance(100 * 1000)
  assert.equal(getStatus(), 'checking')
})

test('성공하면_목록_캐시를_고친다', async () => {
  const other = { ...EVENT, id: '2' }
  await loadEventList(async () => ({ events: [EVENT, other], count: 2 }))
  const { store, answerSync, advance } = setup()

  store.sync(ID, BEFORE)
  await answerSync('resolve', ISSUES_RESULT)
  assert.equal(store.getState(ID).status, 'warning')
  assert.deepEqual(getEventListCache().events, [{ ...EVENT, ...SHEET }, other])

  await advance(SYNC_COOLDOWN_MS)
  const before = getEventListCache()
  store.sync(ID, AFTER)
  await answerSync('reject', serverError(404, 'SHEET-404'))
  assert.equal(getEventListCache(), before)
})

test('성공과_실패_답을_받으면_기록을_지운다', async () => {
  for (const [method, value, status] of [
    ['resolve', RESULT, 'success'],
    ['reject', serverError(404, 'SHEET-404-TAB'), 'failed'],
    ['reject', serverError(409, 'EVENT-409'), 'conflict'],
  ]) {
    const { store, storage, getStatus, answerSync } = setup()
    store.sync(ID, BEFORE)
    assert.equal(storage.store.size, 1)
    await answerSync(method, value)
    assert.equal(getStatus(), status)
    assert.equal(storage.store.size, 0, status)
  }
})

test('성공이라는데_확인할_행의_목록이_비어_있어도_반영_중에_갇히지_않는다', async () => {
  for (const broken of [
    { missingRowCount: 1, missingRows: [] },
    { duplicateGroupCount: 1, duplicateGroups: undefined },
  ]) {
    const { store, getStatus, answerSync, answerRead } = setup()
    store.sync(ID, BEFORE)
    await answerSync('resolve', { ...RESULT, ...broken })
    assert.equal(getStatus(), 'unknown')
    // 반영은 됐으므로 시각을 확인하면 성공이다.
    store.check(ID)
    await answerRead('resolve', { ...EVENT, ...SHEET })
    assert.equal(getStatus(), 'success')
  }
})

test('확인이_끝나도_다른_탭이_새로_적은_기록은_지우지_않는다', async () => {
  const { store, storage, clock, answerRead } = await setupUnknown()
  const newLock = JSON.stringify({ startedAt: clock.now + 1000, syncedAtBefore: AFTER })
  storage.setItem(KEY, newLock)
  store.check(ID)
  await answerRead('resolve', { ...EVENT, ...SHEET })
  assert.equal(store.getState(ID).status, 'success')
  assert.equal(storage.getItem(KEY), newLock)
})

test('안내를_닫으면_평소로_돌아가고_버튼이_꺼져_있을_때는_닫히지_않는다', async () => {
  const { store, getStatus, answerSync } = setup()
  store.sync(ID, BEFORE)
  store.dismiss(ID)
  assert.equal(getStatus(), 'syncing')
  await answerSync('reject', serverError(404, 'SHEET-404'))
  store.dismiss(ID)
  assert.equal(getStatus(), 'idle')

  const unknown = await setupUnknown()
  unknown.store.dismiss(ID)
  assert.equal(unknown.getStatus(), 'unknown')
  assert.equal(unknown.storage.store.size, 1)
})

test('저장소를_쓸_수_없어도_화면이_열려_있는_동안은_잠근다', async () => {
  const { store, syncCalls, answerSync, getStatus } = setup({ storage: undefined })
  store.sync(ID, BEFORE)
  await answerSync('reject', noResponse())
  assert.equal(getStatus(), 'unknown')
  store.sync(ID, BEFORE)
  assert.equal(syncCalls.length, 1)
})

test('로그아웃하거나_계정이_바뀌면_2분이_지나도_읽지_않는다', async () => {
  const { store, session, readCalls, getStatus, answerRead, advance } = await setupUnknown()
  store.check(ID)
  await answerRead('resolve', EVENT)
  assert.equal(getStatus(), 'unchanged')

  session.id = 'session-b'
  await advance(SYNC_LOCK_MS)
  assert.equal(readCalls.length, 1)
  assert.equal(getStatus(), 'idle')
})

test('앞_세션의_안내는_새_세션에_보이지_않는다', async () => {
  const { store, session, getStatus, answerSync } = setup()
  store.sync(ID, BEFORE)
  await answerSync('reject', serverError(404, 'SHEET-404'))
  assert.equal(getStatus(), 'failed')

  session.id = 'session-b'
  assert.equal(getStatus(), 'idle')
  assert.equal(store.getState(ID), store.getState(ID))
})

test('답을_기다리는_사이에_세션이_바뀌면_결과를_버린다', async () => {
  await loadEventList(async () => ({ events: [EVENT], count: 1 }))
  const before = getEventListCache()

  const syncing = setup()
  syncing.store.sync(ID, BEFORE)
  syncing.session.id = 'session-b'
  await syncing.answerSync('resolve', RESULT)
  assert.equal(syncing.getStatus(), 'idle')
  // 끝난 반영이라 다시 로그인한 사람을 잠가 두지 않는다.
  assert.equal(syncing.storage.store.size, 0)

  const checking = await setupUnknown()
  checking.store.check(ID)
  checking.session.id = 'session-b'
  await checking.answerRead('resolve', { ...EVENT, ...SHEET })
  // 결과를 모르는 채 다시 로그인한 것이라, 새 화면을 연 것처럼 남은 기록으로 잠근다.
  assert.equal(checking.getStatus(), 'unknown')
  assert.equal(getEventListCache(), before)
})

test('세션이_바뀐_뒤에_응답이_끊겨도_앞_세션의_타이머를_걸지_않는다', async () => {
  const { store, session, readCalls, answerSync, advance } = setup()
  store.sync(ID, BEFORE)
  session.id = 'session-b'
  await answerSync('reject', noResponse())
  await advance(SYNC_LOCK_MS)
  assert.equal(readCalls.length, 0)
  assert.equal(store.getState(ID).status, 'idle')
})

const PAYLOAD = {
  spreadsheetId: 'sheet-b',
  sheetId: 7,
  searchColumns: ['이름', '학번'],
  displayColumns: null,
}

test('다시_고른_시트를_저장해도_반영과_같은_상태를_거친다', async () => {
  const { store, storage, relinkCalls, syncCalls, answerRelink, getStatus } = setup()
  await loadEventList(async () => ({ events: [EVENT], count: 1 }))

  const saving = store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  assert.equal(getStatus(), 'syncing')
  assert.ok(storage.store.has(KEY))
  assert.equal(syncCalls.length, 0)
  assert.deepEqual([relinkCalls[0].id, relinkCalls[0].body], [ID, PAYLOAD])

  // 저장하는 동안에는 반영도, 저장도 다시 시작하지 않는다.
  store.sync(ID, BEFORE)
  assert.equal(await store.relink(ID, BEFORE, PAYLOAD, '최종 확인'), null)
  assert.deepEqual([syncCalls.length, relinkCalls.length], [0, 1])

  await answerRelink('resolve', RESULT)
  // 화면이 저장이 끝났는지 알 수 있게 결과를 돌려준다.
  assert.deepEqual(await saving, SYNCED_STATE)
  assert.deepEqual(store.getState(ID), LOCKED_STATE)
  assert.equal(storage.store.has(KEY), false)
  assert.equal(getEventListCache().events[0].fileName, SHEET.fileName)
})

test('저장에_실패하면_고른_탭의_이름으로_알리고_다시_저장할_수_있다', async () => {
  const { store, relinkCalls, answerRelink, getStatus } = setup()
  store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  await answerRelink('reject', serverError(404, 'SHEET-404-TAB'))
  assert.equal(getStatus(), 'failed')
  // 카드가 보여 주는 탭은 저장하기 전의 탭이다.
  assert.equal(
    getSyncNotice(store.getState(ID), EVENT).lines[0].text,
    '시트에서 ‘최종 확인’ 탭을 찾을 수 없어요.',
  )

  store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  assert.equal(relinkCalls.length, 2)
  await answerRelink('reject', serverError(409, 'EVENT-409'))
  assert.equal(getStatus(), 'conflict')
})

test('저장의_응답이_끊기면_같은_2분_잠금을_건다', async () => {
  const { store, relinkCalls, syncCalls, answerRelink, answerRead, getStatus } = setup()
  const saving = store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  await answerRelink('reject', noResponse())
  assert.equal((await saving).status, 'unknown')
  assert.equal(getStatus(), 'unknown')

  store.sync(ID, BEFORE)
  assert.equal(await store.relink(ID, BEFORE, PAYLOAD, '최종 확인'), null)
  assert.deepEqual([syncCalls.length, relinkCalls.length], [0, 1])

  store.check(ID)
  await answerRead('resolve', { ...EVENT, ...SHEET })
  assert.deepEqual(store.getState(ID), {
    status: 'success',
    sheet: { ...SHEET, ...LINK },
    isIssuesUnknown: true,
  })
})

test('저장의_결과를_나중에_확인하면_카드의_링크도_새_시트로_바뀐다', async () => {
  await loadEventList(async () => ({ events: [EVENT], count: 1 }))
  const { store, answerRelink, answerRead } = setup()
  store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  await answerRelink('reject', noResponse())

  // 저장한 화면을 떠나 대시보드에서 확인한다.
  const saved = {
    ...EVENT,
    ...SHEET,
    sheetSpreadsheetId: PAYLOAD.spreadsheetId,
    sheetTabId: PAYLOAD.sheetId,
  }
  store.check(ID)
  await answerRead('resolve', saved)
  assert.deepEqual(getEventListCache().events, [saved])
})

// 반영을 눌러 바로 성공한 때까지
const setupSynced = async (result = RESULT) => {
  const context = setup()
  context.store.sync(ID, BEFORE)
  await context.answerSync('resolve', result)
  return context
}

test('성공하면_30초_동안_다시_보내지_않는다', async () => {
  const { store, storage, syncCalls, getStatus, advance } = await setupSynced()
  store.sync(ID, AFTER)
  await advance(29_999)
  store.sync(ID, AFTER)
  assert.deepEqual([syncCalls.length, getStatus()], [1, 'success'])
  assert.equal(await store.sync(ID, AFTER), null)
  // 서버가 기준이라 브라우저에는 적지 않는다.
  assert.equal(storage.store.size, 0)

  await advance(1)
  store.sync(ID, AFTER)
  assert.deepEqual([syncCalls.length, getStatus()], [2, 'syncing'])
})

test('확인할_행이_있는_성공과_바뀐_내용_없음도_잠근다', async () => {
  for (const [result, status, isSameContent] of [
    [ISSUES_RESULT, 'warning', false],
    [{ ...RESULT, changed: false }, 'success', true],
    [{ ...ISSUES_RESULT, changed: false }, 'warning', true],
  ]) {
    const { store, syncCalls, advance } = await setupSynced(result)
    const state = store.getState(ID)
    assert.deepEqual([state.status, state.isSameContent], [status, isSameContent])
    store.sync(ID, AFTER)
    assert.equal(syncCalls.length, 1, status)
    await advance(SYNC_COOLDOWN_MS)
    store.sync(ID, AFTER)
    assert.equal(syncCalls.length, 2, status)
  }
})

test('실패와_409_뒤에는_바로_다시_보낸다', async () => {
  for (const error of [serverError(404, 'SHEET-404'), serverError(409, 'EVENT-409')]) {
    const { store, syncCalls, answerSync } = setup()
    store.sync(ID, BEFORE)
    await answerSync('reject', error)
    assert.equal(store.getState(ID).cooldownUntil, undefined)
    store.sync(ID, BEFORE)
    assert.equal(syncCalls.length, 2)
  }
})

test('서버가_거절하면_남은_초만큼_잠그고_끝나면_안내가_사라진다', async () => {
  const { store, storage, syncCalls, getStatus, answerSync, advance } = setup()
  store.sync(ID, BEFORE)
  await answerSync('reject', tooSoonError(12))
  assert.equal(getStatus(), 'cooldown')
  assert.equal(store.getState(ID).cooldownUntil, STARTED_AT + 12_000)
  assert.equal(storage.store.size, 0)

  await advance(11_999)
  store.sync(ID, BEFORE)
  store.dismiss(ID)
  assert.deepEqual([syncCalls.length, getStatus()], [1, 'cooldown'])

  await advance(1)
  assert.equal(getStatus(), 'idle')
  store.sync(ID, BEFORE)
  assert.equal(syncCalls.length, 2)
})

test('잠금이_끝나면_성공_안내는_남고_잠금만_풀린다', async () => {
  const { store, advance } = await setupSynced()
  let count = 0
  store.subscribe(() => count++)
  await advance(29_999)
  assert.deepEqual([store.getState(ID), count], [LOCKED_STATE, 0])

  // 버튼을 다시 켜도록 화면에 알린다.
  await advance(1)
  assert.deepEqual([store.getState(ID), count], [SYNCED_STATE, 1])
  assert.equal('cooldownUntil' in store.getState(ID), false)
})

test('잠긴_동안에도_다시_고른_시트는_저장한다', async () => {
  const synced = await setupSynced()
  synced.store.relink(ID, AFTER, PAYLOAD, '최종 확인')
  assert.deepEqual([synced.relinkCalls.length, synced.getStatus()], [1, 'syncing'])

  // 서버가 거절해 잠긴 동안에도 같다.
  const tooSoon = setup()
  tooSoon.store.sync(ID, BEFORE)
  await tooSoon.answerSync('reject', tooSoonError(12))
  tooSoon.store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  assert.deepEqual([tooSoon.relinkCalls.length, tooSoon.getStatus()], [1, 'syncing'])
})

test('잠긴_동안_시작한_다시_고르기가_진행_중일_때_앞선_잠금_타이머는_상태를_건드리지_않는다', async () => {
  const { store, syncCalls, answerRelink, getStatus, advance } = await setupSynced()
  await advance(10_000)
  store.relink(ID, AFTER, PAYLOAD, '최종 확인')
  const saving = store.getState(ID)
  // 앞선 반영의 30초가 끝나는 때다.
  await advance(20_000)
  assert.equal(store.getState(ID), saving)
  assert.equal(getStatus(), 'syncing')
  store.sync(ID, AFTER)
  assert.equal(syncCalls.length, 1)

  await answerRelink('reject', serverError(404, 'SHEET-404'))
  assert.equal(getStatus(), 'failed')
})

test('다시_고른_시트를_저장해도_반영은_30초_잠긴다', async () => {
  const { store, syncCalls, answerRelink, advance } = setup()
  store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
  await answerRelink('resolve', RESULT)
  await advance(29_999)
  store.sync(ID, AFTER)
  assert.equal(syncCalls.length, 0)
  await advance(1)
  store.sync(ID, AFTER)
  assert.equal(syncCalls.length, 1)
})

// 시트나 탭, 항목을 바꾼 저장이다. 명단이 우연히 같아도 연결은 바뀌었다.
test('다시_고르기가_changed_false_로_성공해도_isSameContent_로_알리지_않는다', async () => {
  for (const [result, status] of [
    [RESULT, 'success'],
    [ISSUES_RESULT, 'warning'],
  ]) {
    const { store, clock, answerRelink } = setup()
    const saving = store.relink(ID, BEFORE, PAYLOAD, '최종 확인')
    await answerRelink('resolve', { ...result, changed: false })
    assert.equal((await saving).isSameContent, false)
    const state = store.getState(ID)
    assert.deepEqual([state.status, state.isSameContent], [status, false])
    assert.equal(getSyncNotice(state, EVENT, clock.now).title, '250명 반영했어요')
  }
})

// 이 안내는 '확인할 행이 있는지는 다시 반영하면 볼 수 있어요.'라고 권한다.
test('확인으로_성공이_된_반영은_잠그지_않는다', async () => {
  const { store, syncCalls, answerRead } = await setupUnknown()
  store.check(ID)
  await answerRead('resolve', { ...EVENT, ...SHEET })
  assert.equal(store.getState(ID).status, 'success')
  assert.equal(store.getState(ID).cooldownUntil, undefined)
  store.sync(ID, AFTER)
  assert.equal(syncCalls.length, 2)
})

test('잠긴_동안에는_안내를_닫지_못하고_끝나면_닫는다', async () => {
  const { store, getStatus, advance } = await setupSynced()
  store.dismiss(ID)
  assert.equal(getStatus(), 'success')
  await advance(SYNC_COOLDOWN_MS)
  store.dismiss(ID)
  assert.equal(getStatus(), 'idle')
})

test('앞_잠금의_타이머는_다음_반영의_잠금을_풀지_않는다', async () => {
  const { store, clock, answerRelink, advance } = await setupSynced()
  await advance(10_000)
  store.relink(ID, AFTER, PAYLOAD, '최종 확인')
  await answerRelink('resolve', RESULT)
  const cooldownUntil = clock.now + SYNC_COOLDOWN_MS

  // 앞 반영의 30초가 끝났다.
  await advance(20_000)
  assert.equal(store.getState(ID).cooldownUntil, cooldownUntil)
  await advance(10_000)
  assert.equal(store.getState(ID).cooldownUntil, undefined)
})

// 숨겨진 탭에서는 브라우저가 타이머를 늦게 부른다.
test('타이머가_늦어도_30초가_지났으면_다시_보낸다', async () => {
  const { store, clock, syncCalls, getStatus, answerSync, advance } = await setupSynced()
  clock.now += SYNC_COOLDOWN_MS
  store.sync(ID, AFTER)
  assert.equal(syncCalls.length, 2)
  // 늦게 온 앞 타이머는 지금 반영을 건드리지 않는다.
  await advance(0)
  assert.equal(getStatus(), 'syncing')
  await answerSync('resolve', RESULT)
  assert.equal(store.getState(ID).cooldownUntil, clock.now + SYNC_COOLDOWN_MS)
})

test('페이지마다_따로_잠근다', async () => {
  const { store, syncCalls } = await setupSynced()
  store.sync('2', BEFORE)
  assert.deepEqual(
    syncCalls.map(({ id }) => id),
    [ID, '2'],
  )
})

test('세션이_바뀌면_앞_세션의_잠금은_없다', async () => {
  const { store, session, syncCalls, getStatus, answerSync, advance } = await setupSynced()
  session.id = 'session-b'
  assert.equal(getStatus(), 'idle')
  store.sync(ID, AFTER)
  assert.equal(syncCalls.length, 2)

  // 앞 세션의 타이머가 새 세션의 상태를 건드리지 않는다.
  await advance(SYNC_COOLDOWN_MS)
  assert.equal(getStatus(), 'syncing')
  await answerSync('resolve', RESULT)
  assert.equal(getStatus(), 'success')
})
