import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readResultSession, resolveResultContext, saveResultSession } from './resultSession.js'

const createMemoryStorage = () => {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  }
}

const formDetail = {
  eventId: '735412345678901234',
  eventTitle: '여름 세미나 신청',
  eventType: 'FORM',
  searchColumns: ['이름', '학번'],
}
const searchData = { 이름: '조성찬', 학번: '24' }

test('location.state 가 유효하면 그대로 조회 컨텍스트를 만든다', () => {
  const storage = createMemoryStorage()
  const context = resolveResultContext({
    searchParamsEventId: '735412345678901234',
    locationState: { eventId: '735412345678901234', eventDetail: formDetail, userSearchData: searchData },
    storage,
  })
  assert.deepEqual(context, {
    kind: 'ready',
    eventId: '735412345678901234',
    eventDetail: formDetail,
    userSearchData: searchData,
  })
})

test('새로고침 등으로 location.state 가 비어도 sessionStorage 에서 같은 eventId 조회 입력을 복구한다', () => {
  const storage = createMemoryStorage()
  saveResultSession('735412345678901234', { eventDetail: formDetail, userSearchData: searchData }, storage)

  const context = resolveResultContext({
    searchParamsEventId: '735412345678901234',
    locationState: null,
    storage,
  })
  assert.deepEqual(context, {
    kind: 'ready',
    eventId: '735412345678901234',
    eventDetail: formDetail,
    userSearchData: searchData,
  })
})

test('다른 이벤트의 sessionStorage 기록은 복구하지 않고 입력 화면 이동(needsInput)을 돌려준다', () => {
  const storage = createMemoryStorage()
  saveResultSession('111', { eventDetail: formDetail, userSearchData: searchData }, storage)

  assert.deepEqual(
    resolveResultContext({ searchParamsEventId: '222', locationState: null, storage }),
    { kind: 'needsInput', eventId: '222' },
  )
})

test('URL eventId 와 location.state 의 eventId 가 다르면 state 를 무시하고 해당 eventId 기준으로 판단한다', () => {
  const storage = createMemoryStorage()
  assert.deepEqual(
    resolveResultContext({
      searchParamsEventId: '222',
      locationState: { eventId: '111', eventDetail: formDetail, userSearchData: searchData },
      storage,
    }),
    { kind: 'needsInput', eventId: '222' },
  )
})

test('eventId 가 전혀 없으면 missingEventId 를 돌려준다', () => {
  const storage = createMemoryStorage()
  assert.deepEqual(
    resolveResultContext({ searchParamsEventId: null, locationState: null, storage }),
    { kind: 'missingEventId' },
  )
})

test('저장소 JSON 이 깨졌거나 예외가 나도 안전하게 null 을 돌려준다', () => {
  const brokenStorage = {
    getItem: () => '{broken-json',
    setItem: () => {
      throw new Error('QuotaExceededError')
    },
  }
  assert.doesNotThrow(() => saveResultSession('123', { eventDetail: formDetail, userSearchData: searchData }, brokenStorage))
  assert.equal(readResultSession('123', brokenStorage), null)
})
