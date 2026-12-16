// node --test 로 실행한다. 브라우저 window·localStorage 를 흉내 낸 뒤 authStorage 를 불러온다(불러올 때 storage 리스너를 단다).
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'

globalThis.window = new EventTarget()
const store = new Map()
// 'set <key>' / 'remove <key>' 를 쓴 순서대로 남긴다.
const writes = []
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => {
    writes.push(`set ${key}`)
    store.set(key, String(value))
  },
  removeItem: (key) => {
    writes.push(`remove ${key}`)
    store.delete(key)
  },
}

const auth = await import('./authStorage.js')
const cache = await import('./eventListCache.js')

// eslint 전역이 globals.browser 뿐이므로 Buffer 대신 btoa 를 쓴다(getTokenExpiresAt 은 패딩이 있어도 읽는다).
const makeToken = (expSeconds) =>
  `${btoa(JSON.stringify({ alg: 'none' }))}.${btoa(JSON.stringify({ exp: expSeconds }))}.sig`
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600
// 다른 탭이 localStorage 를 바꿨을 때 이 탭에 오는 storage 이벤트. key 가 null 이면 저장소 전체 삭제, newValue 가 null 이면 키 삭제다.
const fireStorage = (key, newValue = null) => window.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }))
const fillEventList = () => cache.loadEventList(async () => ({ events: [{ id: 'e1' }], count: 1 }))

beforeEach(() => {
  store.clear()
  writes.length = 0
  cache.clearEventListCache()
})

// 다른 탭은 이 탭의 쓰기를 한 키씩 쓴 순서대로 본다. 어느 순간에도 토큰과 세션 id 가 서로 다른 계정의 것이면,
// 이전 계정의 요청이 새 계정 토큰으로 다시 전송되거나 새 세션이 이전 토큰으로 조회할 수 있다.
test('다른 계정으로 로그인하는 어느 쓰기 시점에도 토큰과 세션 id 가 어긋나 보이지 않는다', () => {
  const previousToken = makeToken(inOneHour())
  auth.setAuthSession({ accessToken: previousToken })
  const previousSessionId = auth.getAuthSessionId()
  const seen = []
  const { setItem, removeItem } = globalThis.localStorage
  const snapshot = () => seen.push([store.get('accessToken') ?? null, store.get('authSessionId') ?? null])
  globalThis.localStorage.setItem = (key, value) => {
    setItem(key, value)
    snapshot()
  }
  globalThis.localStorage.removeItem = (key) => {
    removeItem(key)
    snapshot()
  }

  const nextToken = makeToken(inOneHour() + 60)
  try {
    auth.setAuthSession({ accessToken: nextToken })
  } finally {
    globalThis.localStorage.setItem = setItem
    globalThis.localStorage.removeItem = removeItem
  }

  const nextSessionId = auth.getAuthSessionId()
  for (const [token, sessionId] of seen) {
    if (token === null) continue
    assert.equal(sessionId, token === previousToken ? previousSessionId : nextSessionId)
  }
  assert.deepEqual(seen.at(-1), [nextToken, nextSessionId])
})

test('로그인 알림을 받을 때는 새 토큰과 새 세션 id 가 이미 저장돼 있다', () => {
  const token = makeToken(inOneHour())
  const previousSessionId = auth.getAuthSessionId()
  let seen = null
  window.addEventListener(
    auth.getAuthEventName(),
    () => {
      seen = { token: auth.getStoredAccessToken(), sessionId: auth.getAuthSessionId() }
    },
    { once: true },
  )

  auth.setAuthSession({ accessToken: token })

  assert.equal(seen.token, token)
  assert.notEqual(seen.sessionId, null)
  assert.notEqual(seen.sessionId, previousSessionId)
})

test('토큰 갱신은 세션 id 를 바꾸지 않고 알림을 한 번 보낸다', () => {
  auth.setAuthSession({ accessToken: makeToken(inOneHour()) })
  const sessionId = auth.getAuthSessionId()
  let notified = 0
  const onChange = () => {
    notified += 1
  }
  window.addEventListener(auth.getAuthEventName(), onChange)

  const refreshed = makeToken(inOneHour() + 60)
  auth.refreshAuthSession(refreshed)
  window.removeEventListener(auth.getAuthEventName(), onChange)

  assert.equal(auth.getAuthSessionId(), sessionId)
  assert.equal(auth.getStoredAccessToken(), refreshed)
  assert.equal(notified, 1)
})

test('로그아웃하면 토큰을 지운 뒤 마지막에 세션 id 를 바꾼다', () => {
  auth.setAuthSession({ accessToken: makeToken(inOneHour()) })
  writes.length = 0

  auth.clearAuthSession()

  assert.equal(writes.at(-1), 'set authSessionId')
  assert.ok(writes.indexOf('remove accessToken') < writes.indexOf('set authSessionId'))
  assert.ok(writes.indexOf('remove authExpiresAt') < writes.indexOf('set authSessionId'))
})

test('다른 탭이 같은 세션의 토큰을 갱신해도 목록 캐시를 그대로 둔다', async () => {
  await fillEventList()
  const before = cache.getEventListCache()

  fireStorage('accessToken')
  fireStorage('authExpiresAt')
  fireStorage('refreshToken')
  fireStorage('userNickname')

  assert.equal(cache.getEventListCache(), before)
})

test('다른 탭에서 세션 id 가 바뀌면 목록 캐시를 비운다', async () => {
  await fillEventList()
  const { session } = cache.getEventListCache()

  fireStorage('authSessionId')

  assert.equal(cache.getEventListCache().events, null)
  assert.equal(cache.getEventListCache().session, session + 1)
})

test('다른 탭에서 저장소를 통째로 지우면 목록 캐시를 비운다', async () => {
  await fillEventList()
  const { session } = cache.getEventListCache()

  fireStorage(null)

  assert.equal(cache.getEventListCache().events, null)
  assert.equal(cache.getEventListCache().session, session + 1)
})

// 목록 조회에 실패한 화면만 subscribeAuthRecovery 로 인증 복구를 기다린다(fetchEvents·fetchClosedEvents).
const watchRecovery = () => {
  const calls = { count: 0 }
  const unsubscribe = auth.subscribeAuthRecovery(() => {
    calls.count += 1
  })
  return { calls, unsubscribe }
}

test('목록을 불러오지 못한 화면은 이 탭의 로그인·갱신 알림을 받으면 다시 조회한다', () => {
  auth.setAuthSession({ accessToken: makeToken(inOneHour()) })
  const { calls, unsubscribe } = watchRecovery()

  window.dispatchEvent(new Event(auth.getAuthEventName()))
  unsubscribe()

  assert.equal(calls.count, 1)
})

test('다른 탭의 토큰 갱신은 access 토큰 쓰기 한 번에만 다시 조회한다', () => {
  const token = makeToken(inOneHour())
  auth.setAuthSession({ accessToken: token })
  const { calls, unsubscribe } = watchRecovery()

  // 갱신 한 번에 키마다 storage 이벤트가 따로 온다. 모두 받으면 한 번의 복구로 여러 번 다시 조회한다.
  fireStorage('accessToken', token)
  fireStorage('authExpiresAt', String(Date.now() + 3600e3))
  fireStorage('refreshToken', 'refresh')
  fireStorage('authSessionId', 'session-1')
  fireStorage('userNickname', '운영진')
  unsubscribe()

  assert.equal(calls.count, 1)
})

// 다른 탭의 로그인(setAuthSession)은 이전 토큰 삭제 → 새 세션 id → 새 토큰 순서로 이벤트가 온다. 첫 삭제 이벤트를 받을 때
// 저장소에는 이미 새 토큰이 보일 수 있는데, 그때 다시 조회하면 곧이어 세션 id 이벤트가 캐시를 비우고 같은 조회를 또 보내
// 두 번째 조회가 중복 요청 차단에 걸리고 첫 응답은 버려져 목록이 오류에 남는다.
test('다른 탭의 access 토큰 삭제·저장소 전체 삭제 알림은 쓸 수 있는 토큰이 보여도 다시 조회하지 않는다', () => {
  auth.setAuthSession({ accessToken: makeToken(inOneHour()) })
  const { calls, unsubscribe } = watchRecovery()

  fireStorage('accessToken', null)
  fireStorage(null)
  unsubscribe()

  assert.equal(calls.count, 0)
})

test('다른 탭 로그인은 새 access 토큰이 쓰인 알림에서 한 번만 다시 조회한다', () => {
  const nextToken = makeToken(inOneHour())
  auth.setAuthSession({ accessToken: nextToken }) // 이 탭이 첫 알림을 받을 때 이미 모든 쓰기가 보이는 경우
  const { calls, unsubscribe } = watchRecovery()

  fireStorage('accessToken', null)
  fireStorage('authExpiresAt', null)
  fireStorage('authSessionId', 'session-2')
  assert.equal(calls.count, 0)
  fireStorage('accessToken', nextToken)
  fireStorage('authExpiresAt', String(Date.now() + 3600e3))
  unsubscribe()

  assert.equal(calls.count, 1)
})

test('쓸 수 있는 토큰이 없으면 인증 알림을 받아도 다시 조회하지 않는다', () => {
  const expiredToken = makeToken(Math.floor(Date.now() / 1000) - 60)
  auth.setAuthSession({ accessToken: expiredToken })
  const expired = watchRecovery()
  window.dispatchEvent(new Event(auth.getAuthEventName()))
  fireStorage('accessToken', expiredToken)
  expired.unsubscribe()

  auth.clearAuthSession() // 로그아웃
  const loggedOut = watchRecovery()
  window.dispatchEvent(new Event(auth.getAuthEventName()))
  fireStorage('accessToken', null)
  fireStorage(null)
  loggedOut.unsubscribe()

  assert.equal(expired.calls.count, 0)
  assert.equal(loggedOut.calls.count, 0)
})

test('구독을 정리하면 인증 알림을 받아도 다시 조회하지 않는다', () => {
  const token = makeToken(inOneHour())
  auth.setAuthSession({ accessToken: token })
  const { calls, unsubscribe } = watchRecovery()
  unsubscribe()

  window.dispatchEvent(new Event(auth.getAuthEventName()))
  fireStorage('accessToken', token)

  assert.equal(calls.count, 0)
})
