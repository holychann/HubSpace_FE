import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clearResultSession,
  createUnavailableResultState,
  readResultSession,
  resolveResultContext,
  saveResultSession,
} from './resultSession.js'

const createMemoryStorage = () => {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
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

test('clearResultSession 은 해당 eventId 의 기록만 지우고 다른 이벤트 기록은 남긴다', () => {
  const storage = createMemoryStorage()
  saveResultSession('111', { eventDetail: formDetail, userSearchData: searchData }, storage)
  saveResultSession('222', { eventDetail: formDetail, userSearchData: searchData }, storage)

  clearResultSession('111', storage)

  assert.equal(storage.getItem('hubspace-result-session:111'), null)
  assert.equal(readResultSession('111', storage), null)
  assert.deepEqual(readResultSession('222', storage), {
    eventId: '222',
    eventDetail: formDetail,
    userSearchData: searchData,
  })
})

test('기록을 지운 뒤 location.state 없이 들어오면 입력 화면 이동(needsInput)을 돌려준다', () => {
  const storage = createMemoryStorage()
  saveResultSession('111', { eventDetail: formDetail, userSearchData: searchData }, storage)
  clearResultSession('111', storage)

  assert.deepEqual(
    resolveResultContext({ searchParamsEventId: '111', locationState: null, storage }),
    { kind: 'needsInput', eventId: '111' },
  )
})

test('clearResultSession 은 저장소가 없거나 예외가 나도 던지지 않는다', () => {
  const brokenStorage = {
    removeItem: () => {
      throw new Error('SecurityError')
    },
  }
  assert.doesNotThrow(() => clearResultSession('123', brokenStorage))
  assert.doesNotThrow(() => clearResultSession('123', null))
  assert.doesNotThrow(() => clearResultSession(null, createMemoryStorage()))
})

test('createUnavailableResultState 는 입력값·이벤트 정보 없이 eventId 와 확정 상태만 담는다', () => {
  assert.deepEqual(createUnavailableResultState(111, 'closed'), { eventId: '111', unavailableStatus: 'closed' })
  assert.deepEqual(createUnavailableResultState('222', 'notFound'), { eventId: '222', unavailableStatus: 'notFound' })
})

test('종료·삭제가 확정된 기록(unavailableStatus)은 저장소를 읽지 않고 확정 상태만 돌려준다', () => {
  // 같은 이벤트의 세션 기록이 남아 있어도 그것으로 다시 조회하지 않는다.
  const storage = createMemoryStorage()
  saveResultSession('111', { eventDetail: formDetail, userSearchData: searchData }, storage)
  let reads = 0
  const countingStorage = {
    ...storage,
    getItem: (key) => {
      reads += 1
      return storage.getItem(key)
    },
  }

  for (const status of ['closed', 'notFound']) {
    assert.deepEqual(
      resolveResultContext({
        searchParamsEventId: '111',
        locationState: createUnavailableResultState('111', status),
        storage: countingStorage,
      }),
      { kind: 'unavailable', eventId: '111', status },
    )
  }
  assert.equal(reads, 0)
})

test('URL 에 eventId 가 없어도 state 의 eventId 와 확정 상태로 복원한다', () => {
  assert.deepEqual(
    resolveResultContext({
      searchParamsEventId: null,
      locationState: createUnavailableResultState('111', 'closed'),
      storage: createMemoryStorage(),
    }),
    { kind: 'unavailable', eventId: '111', status: 'closed' },
  )
})

test('다른 이벤트의 unavailableStatus 는 무시하고 URL eventId 기준으로 판단한다', () => {
  const storage = createMemoryStorage()
  const otherEventState = createUnavailableResultState('111', 'closed')

  assert.deepEqual(
    resolveResultContext({ searchParamsEventId: '222', locationState: otherEventState, storage }),
    { kind: 'needsInput', eventId: '222' },
  )

  saveResultSession('222', { eventDetail: formDetail, userSearchData: searchData }, storage)
  assert.deepEqual(
    resolveResultContext({ searchParamsEventId: '222', locationState: otherEventState, storage }),
    { kind: 'ready', eventId: '222', eventDetail: formDetail, userSearchData: searchData },
  )
})

test('unavailableStatus 가 closed·notFound 가 아니면 무시한다', () => {
  const storage = createMemoryStorage()
  for (const status of ['error', 'CLOSED', '', null, undefined, true]) {
    assert.deepEqual(
      resolveResultContext({
        searchParamsEventId: '111',
        locationState: { eventId: '111', unavailableStatus: status },
        storage,
      }),
      { kind: 'needsInput', eventId: '111' },
    )
  }
})
