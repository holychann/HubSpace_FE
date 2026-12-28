// node --test 로 실행한다. 브라우저 localStorage 대신 Map 으로 흉내 낸다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SYNC_LOCK_MS } from './sheetSync.js'
import { clearSyncLock, readSyncLock, writeSyncLock } from './sheetSyncLock.js'

const KEY = 'sheetSyncPending:812345678901234567'
const EVENT_ID = '812345678901234567'
const STARTED_AT = Date.parse('2026-12-28T14:20:00+09:00')
const LOCK = { startedAt: STARTED_AT, syncedAtBefore: '2026-12-24T18:05:12' }

const createStorage = (entries = []) => {
  const store = new Map(entries)
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }
}

test('2분이_지나지_않은_기록만_돌려준다', () => {
  const storage = createStorage()
  assert.equal(readSyncLock(storage, EVENT_ID, STARTED_AT), null)

  writeSyncLock(storage, EVENT_ID, LOCK)
  assert.deepEqual(readSyncLock(storage, EVENT_ID, STARTED_AT), LOCK)
  assert.deepEqual(readSyncLock(storage, EVENT_ID, STARTED_AT + SYNC_LOCK_MS - 1), LOCK)
  assert.equal(readSyncLock(storage, EVENT_ID, STARTED_AT + SYNC_LOCK_MS), null)
  assert.equal(readSyncLock(storage, '1', STARTED_AT), null)

  clearSyncLock(storage, EVENT_ID, STARTED_AT)
  assert.equal(readSyncLock(storage, EVENT_ID, STARTED_AT), null)
})

test('다른_탭이_새로_적은_기록은_지우지_않는다', () => {
  const storage = createStorage()
  writeSyncLock(storage, EVENT_ID, { ...LOCK, startedAt: STARTED_AT + 1000 })
  clearSyncLock(storage, EVENT_ID, STARTED_AT)
  assert.equal(storage.store.size, 1)
  clearSyncLock(storage, EVENT_ID, STARTED_AT + 1000)
  assert.equal(storage.store.size, 0)
})

test('기기_시계를_뒤로_돌렸으면_잠그지_않는다', () => {
  const storage = createStorage()
  writeSyncLock(storage, EVENT_ID, LOCK)
  assert.equal(readSyncLock(storage, EVENT_ID, STARTED_AT - 1), null)
})

test('누른_시각과_그때의_반영_시각만_남긴다', () => {
  const storage = createStorage()
  writeSyncLock(storage, EVENT_ID, { ...LOCK, status: 'unknown', fileName: '납부 명단' })
  assert.deepEqual([...storage.store], [[KEY, JSON.stringify(LOCK)]])
})

test('깨진_값은_없는_것으로_본다', () => {
  const broken = [
    '',
    '{',
    'null',
    '1',
    '[]',
    '{}',
    JSON.stringify({ ...LOCK, startedAt: String(STARTED_AT) }),
    JSON.stringify({ startedAt: STARTED_AT }),
    JSON.stringify({ ...LOCK, syncedAtBefore: null }),
  ]
  for (const value of broken) {
    assert.equal(readSyncLock(createStorage([[KEY, value]]), EVENT_ID, STARTED_AT), null, value)
  }
})

test('저장소를_쓸_수_없어도_던지지_않는다', () => {
  const blocked = () => {
    throw new Error('저장소를 쓸 수 없음')
  }
  const storage = { getItem: blocked, setItem: blocked, removeItem: blocked }
  for (const unusable of [storage, undefined]) {
    assert.equal(readSyncLock(unusable, EVENT_ID, STARTED_AT), null)
    writeSyncLock(unusable, EVENT_ID, LOCK)
    clearSyncLock(unusable, EVENT_ID, STARTED_AT)
  }
})
