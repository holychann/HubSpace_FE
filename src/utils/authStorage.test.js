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
// 다른 탭이 localStorage 를 바꿨을 때 이 탭에 오는 storage 이벤트. key 가 null 이면 저장소 전체 삭제다.
const fireStorage = (key) => window.dispatchEvent(Object.assign(new Event('storage'), { key }))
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
