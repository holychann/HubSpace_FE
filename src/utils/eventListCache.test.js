import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clearEventListCache,
  getEventListCache,
  loadEventList,
  syncCachedEvent,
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
