import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clearEventListCache,
  getEventListCache,
  loadEventList,
  syncCachedEvent,
  updateCachedSheetSync,
} from './eventListCache.js'

const events = [
  { id: 'form-1', eventTitle: '겨울 세미나 신청', isActive: true },
  { id: 'file-2', eventTitle: '장학금 선발 결과', isActive: true },
]

const fillCache = () => loadEventList(async () => ({ events, count: events.length }))

beforeEach(() => clearEventListCache())

test('다시 불러온 이벤트가 진행 중이면 목록 캐시의 이름만 맞춘다', async () => {
  await fillCache()
  const { fetchedAt } = getEventListCache()

  syncCachedEvent({ id: 'form-1', eventTitle: '봄 세미나 신청', isActive: true })

  const cache = getEventListCache()
  assert.deepEqual(cache.events, [{ ...events[0], eventTitle: '봄 세미나 신청' }, events[1]])
  assert.equal(cache.count, 2)
  assert.equal(cache.fetchedAt, fetchedAt)
})

test('다시 불러온 이벤트가 종료됐으면 진행 중 목록 캐시에서 뺀다', async () => {
  await fillCache()

  syncCachedEvent({ id: 'form-1', eventTitle: '겨울 세미나 신청', isActive: false })

  assert.deepEqual(getEventListCache().events, [events[1]])
  assert.equal(getEventListCache().count, 1)
})

test('진행 여부를 알 수 없거나 목록 캐시가 없으면 아무것도 바꾸지 않는다', async () => {
  syncCachedEvent({ id: 'form-1', eventTitle: '봄 세미나 신청', isActive: true })
  syncCachedEvent({ id: 'form-1', eventTitle: '봄 세미나 신청', isActive: false })
  assert.equal(getEventListCache().events, null)

  await fillCache()
  const before = getEventListCache()
  syncCachedEvent({ id: 'form-1', eventTitle: '봄 세미나 신청', isActive: undefined })
  assert.equal(getEventListCache(), before)
})

const sheetSync = {
  count: 250,
  fileName: '2026-2 학생회비 최종 명단',
  sheetTabName: '최종 확인',
  sheetSyncedAt: '2026-12-28T14:20:12',
}

test('시트를 반영하면 목록 캐시에서 그 페이지의 인원, 시트 이름, 탭 이름, 반영 시각만 맞춘다', async () => {
  await fillCache()
  const { fetchedAt } = getEventListCache()

  // 반영 결과에 다른 값이 섞여 있어도 목록에 넣지 않는다.
  updateCachedSheetSync('file-2', { ...sheetSync, missingRowCount: 2 })

  const cache = getEventListCache()
  assert.deepEqual(cache.events, [events[0], { ...events[1], ...sheetSync }])
  assert.equal(cache.count, 2)
  assert.equal(cache.fetchedAt, fetchedAt)
})

test('목록 캐시가 없거나 그 페이지가 없으면 시트를 반영해도 아무것도 바꾸지 않는다', async () => {
  updateCachedSheetSync('file-2', sheetSync)
  assert.equal(getEventListCache().events, null)

  await fillCache()
  const before = getEventListCache()
  updateCachedSheetSync('other', sheetSync)
  assert.equal(getEventListCache(), before)
})

test('목록을 조회하는 중에 시트를 반영하면 반영하기 전에 읽은 응답으로 덮지 않는다', async () => {
  await fillCache()
  let release
  const loading = loadEventList(
    () => new Promise((resolve) => (release = () => resolve({ events, count: events.length }))),
  )

  updateCachedSheetSync('file-2', sheetSync)
  release()
  await loading

  assert.deepEqual(getEventListCache().events[1], { ...events[1], ...sheetSync })
})

// 대시보드의 '다시 시도'와 인증 복구 뒤 자동 재조회(useFetchEvents)가 기대는 동작.
test('조회 중에 다시 조회하면 진행 중인 조회를 함께 써서 요청을 한 번만 보낸다', async () => {
  let calls = 0
  let release
  const fetchSlowly = () => {
    calls += 1
    return new Promise((resolve) => (release = () => resolve({ events, count: events.length })))
  }

  const first = loadEventList(fetchSlowly)
  const second = loadEventList(fetchSlowly)
  release()
  await Promise.all([first, second])

  assert.equal(first, second)
  assert.equal(calls, 1)
  assert.deepEqual(getEventListCache().events, events)
})

test('조회에 실패하면 실패를 받자마자 다시 조회해도 실패한 조회를 돌려주지 않고 새로 요청한다', async () => {
  let calls = 0
  const fetchOnceFailing = async () => {
    calls += 1
    if (calls === 1) throw new Error('일시 오류')
    return { events, count: events.length }
  }

  const retried = await loadEventList(fetchOnceFailing).catch(() => loadEventList(fetchOnceFailing))

  assert.equal(retried, undefined)
  assert.equal(calls, 2)
  assert.deepEqual(getEventListCache().events, events)
})
