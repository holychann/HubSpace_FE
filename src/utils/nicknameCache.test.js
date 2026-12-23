// node --test 로 실행한다. 브라우저 localStorage 대신 Map 으로 흉내 낸다.
import { afterEach, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clearNicknameCache,
  getCachedIsAdmin,
  getCachedNickname,
  hasCachedProfile,
  markNotAdmin,
  saveUserProfile,
  subscribeUserProfile,
} from './nicknameCache.js'

beforeEach(() => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }
})

afterEach(() => {
  delete globalThis.window
})

test('닉네임과 관리자 여부를 함께 저장하고 다시 읽는다', () => {
  saveUserProfile({ nickname: '허브', isAdmin: true })
  assert.equal(getCachedNickname(), '허브')
  assert.equal(getCachedIsAdmin(), true)
  assert.equal(hasCachedProfile(), true)
})

test('저장한 적 없으면 둘 다 null 이라 조회가 필요하다고 본다', () => {
  assert.equal(getCachedNickname(), null)
  assert.equal(getCachedIsAdmin(), null)
  assert.equal(hasCachedProfile(), false)
})

test('닉네임만 있는 옛 세션은 관리자 여부를 모르므로 다시 조회한다', () => {
  localStorage.setItem('userNickname', '허브')
  assert.equal(getCachedNickname(), '허브')
  assert.equal(getCachedIsAdmin(), null)
  assert.equal(hasCachedProfile(), false)
})

test('이름이 비면 관리자 여부도 저장하지 않아 다음 진입 때 다시 조회한다', () => {
  for (const nickname of ['', null, undefined]) saveUserProfile({ nickname, isAdmin: true })
  assert.equal(getCachedNickname(), null)
  assert.equal(getCachedIsAdmin(), null)
})

test('isAdmin 이 true 가 아니면 관리자가 아닌 것으로 저장한다', () => {
  for (const isAdmin of [false, undefined, null, 'true', 1]) {
    saveUserProfile({ nickname: '허브', isAdmin })
    assert.equal(getCachedIsAdmin(), false)
    assert.equal(hasCachedProfile(), true)
  }
})

test('알 수 없는 저장 값은 모름으로 본다', () => {
  localStorage.setItem('userNickname', '허브')
  localStorage.setItem('userIsAdmin', 'yes')
  assert.equal(getCachedIsAdmin(), null)
  assert.equal(hasCachedProfile(), false)
})

test('비우면 둘 다 지워 다음 진입 때 다시 조회한다', () => {
  saveUserProfile({ nickname: '허브', isAdmin: true })
  clearNicknameCache()
  assert.equal(getCachedNickname(), null)
  assert.equal(getCachedIsAdmin(), null)
})

test('권한이 없다는 응답을 받으면 닉네임은 남기고 관리자 여부만 내린다', () => {
  saveUserProfile({ nickname: '허브', isAdmin: true })
  markNotAdmin()
  assert.equal(getCachedNickname(), '허브')
  assert.equal(getCachedIsAdmin(), false)
})

test('값이 바뀌면 구독한 화면에 알리고, 구독을 끊으면 알리지 않는다', () => {
  globalThis.window = new EventTarget()
  const seen = []
  const unsubscribe = subscribeUserProfile(() => seen.push(getCachedIsAdmin()))

  saveUserProfile({ nickname: '허브', isAdmin: true })
  markNotAdmin()
  clearNicknameCache()
  assert.deepEqual(seen, [true, false, null])

  unsubscribe()
  saveUserProfile({ nickname: '허브', isAdmin: true })
  assert.equal(seen.length, 3)
})

// 다른 탭이 localStorage 를 바꿨을 때 이 탭에 오는 storage 이벤트. key 가 null 이면 저장소 전체 삭제다.
const fireStorage = (key) => window.dispatchEvent(Object.assign(new Event('storage'), { key }))

test('다른 탭에서 프로필이나 세션이 바뀌거나 저장소가 비워져도 알린다', () => {
  globalThis.window = new EventTarget()
  let calls = 0
  const unsubscribe = subscribeUserProfile(() => {
    calls += 1
  })

  for (const key of ['userNickname', 'userIsAdmin', 'authSessionId', null]) fireStorage(key)
  assert.equal(calls, 4)

  // 화면 테마처럼 프로필과 상관없는 값에는 알리지 않는다.
  fireStorage('hubspace-home-theme')
  assert.equal(calls, 4)

  unsubscribe()
  fireStorage('userIsAdmin')
  assert.equal(calls, 4)
})
