// node --test 로 실행한다. 시각과 타이머를 넘겨 실제로 기다리지 않는다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { clearEventListCache, getEventListCache, loadEventList } from './eventListCache.js'
import { SYNC_LOCK_MS, getSyncNotice } from './sheetSync.js'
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
const serverError = (status, errorCode) =>
  Object.assign(new Error('서버 문구'), {
    isAxiosError: true,
    response: { status, data: { success: false, error: { errorCode, errorMessage: '서버 문구' } } },
  })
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
  const { store, answerSync, syncCalls } = setup()
  const seen = [store.getState(ID).status]
  const unsubscribe = store.subscribe(() => seen.push(store.getState(ID).status))

  store.sync(ID, BEFORE)
  assert.deepEqual(
    syncCalls.map(({ id }) => id),
    [ID],
  )
  await answerSync('resolve', RESULT)
  assert.deepEqual(seen, ['idle', 'syncing', 'success'])
  assert.deepEqual(store.getState(ID), SYNCED_STATE)

  // 화면을 떠났다 돌아온 것처럼 다시 구독해도 남아 있다.
  unsubscribe()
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
  const { store, answerSync } = setup()

  store.sync(ID, BEFORE)
  await answerSync('resolve', {
    ...RESULT,
    missingRowCount: 1,
    missingColumns: ['학번'],
    missingRows: [{ rowNumber: 17, columns: ['학번'] }],
  })
  assert.equal(store.getState(ID).status, 'warning')
  assert.deepEqual(getEventListCache().events, [{ ...EVENT, ...SHEET }, other])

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
  await answerSync('resolve', RESULT)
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
  assert.deepEqual(store.getState(ID), SYNCED_STATE)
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
