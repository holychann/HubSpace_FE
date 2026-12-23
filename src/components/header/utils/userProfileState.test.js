// 다른 탭·같은 탭에서 세션이 바뀔 때 헤더와 서비스 관리 게이트가 이전 계정의 프로필을 남기지 않는지 본다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProfileState, retryProfileState, settleProfileState, syncProfileState } from './userProfileState.js'

const SESSION_A = { sessionId: 'session-a', nickname: '관리자 A', isAdmin: true, hasSession: true }
const EMPTY = { nickname: null, isAdmin: null }
const pick = ({ sessionId, nickname, isAdmin, status }) => ({ sessionId, nickname, isAdmin, status })

test('저장된 프로필이 있으면 조회하지 않고, 하나라도 없으면 조회한다', () => {
  assert.equal(createProfileState(SESSION_A).status, 'ready')
  assert.equal(createProfileState({ ...SESSION_A, isAdmin: null }).status, 'loading')
  // 토큰이 만료돼 있어도 조회하면서 복구한다.
  assert.equal(createProfileState({ ...SESSION_A, ...EMPTY, hasSession: false }).status, 'loading')
})

// 다른 탭의 쓰기는 한 키씩 순서대로 보인다. 프로필이 먼저 지워지고, 그때는 이전 세션 id 와 토큰이 아직 있다.
// 이때 다시 조회하면 곧 토큰이 사라져 갱신이 401 로 끝나고, 로그아웃했을 뿐인데 만료 안내가 뜬다.
test('다른 탭에서 로그아웃하면 관리자 여부부터 모름이 되고, 끝난 세션으로 다시 조회하지 않는다', () => {
  let state = createProfileState(SESSION_A)
  for (const current of [
    { ...SESSION_A, nickname: null },
    { ...SESSION_A, ...EMPTY },
    { ...SESSION_A, ...EMPTY, hasSession: false },
    { sessionId: 'session-out', ...EMPTY, hasSession: false },
  ]) {
    state = syncProfileState(state, current)
    assert.deepEqual(pick(state), { ...pick(current), isAdmin: null, status: 'signedOut' })
  }
})

test('저장소가 통째로 비워져도 로그아웃으로 본다', () => {
  const state = syncProfileState(createProfileState(SESSION_A), { sessionId: null, ...EMPTY, hasSession: false })
  assert.deepEqual(pick(state), { sessionId: null, ...EMPTY, status: 'signedOut' })
})

test('다른 계정으로 로그인하면 새 토큰이 쓰인 뒤 새 세션으로 다시 조회한다', () => {
  let state = syncProfileState(createProfileState(SESSION_A), {
    sessionId: 'session-b',
    ...EMPTY,
    hasSession: false,
  })
  assert.equal(state.status, 'signedOut')

  state = syncProfileState(state, { sessionId: 'session-b', ...EMPTY, hasSession: true })
  assert.deepEqual(pick(state), { sessionId: 'session-b', ...EMPTY, status: 'loading' })

  // 다른 탭이 먼저 조회해 저장했으면 그 값을 쓴다.
  const sessionB = { sessionId: 'session-b', nickname: '관리자 B', isAdmin: true, hasSession: true }
  assert.deepEqual(pick(syncProfileState(state, sessionB)), {
    sessionId: 'session-b',
    nickname: '관리자 B',
    isAdmin: true,
    status: 'ready',
  })
})

test('저장된 이름과 권한이 같아도 세션이 바뀌면 새 세션 id 를 따라간다', () => {
  const state = syncProfileState(createProfileState(SESSION_A), { ...SESSION_A, sessionId: 'session-b' })
  assert.equal(state.sessionId, 'session-b')
})

test('토큰만 만료되거나 갱신된 것은 로그아웃으로 보지 않는다', () => {
  const state = createProfileState(SESSION_A)
  // 절전 뒤처럼 만료된 토큰은 refresh 쿠키로 복구할 수 있다. 상태가 같으면 다시 그리지 않게 같은 객체를 준다.
  assert.equal(syncProfileState(state, { ...SESSION_A, hasSession: false }), state)
  assert.equal(syncProfileState(state, SESSION_A), state)
})

test('권한을 잃으면(COMMON-403) 관리자 여부만 내린다', () => {
  const state = syncProfileState(createProfileState(SESSION_A), { ...SESSION_A, isAdmin: false })
  assert.deepEqual(pick(state), { sessionId: 'session-a', nickname: '관리자 A', isAdmin: false, status: 'ready' })
})

test('이름이 없어 저장하지 못한 관리자도 토큰 갱신 때 화면을 잃지 않고, 권한을 잃으면 따라간다', () => {
  const empty = { sessionId: 'session-a', ...EMPTY, hasSession: true }
  const loaded = settleProfileState(createProfileState(empty), 'session-a', { nickname: null, isAdmin: true })
  assert.deepEqual(pick(loaded), { sessionId: 'session-a', nickname: null, isAdmin: true, status: 'ready' })
  assert.equal(syncProfileState(loaded, empty), loaded)
  assert.equal(syncProfileState(loaded, { ...empty, isAdmin: false }).isAdmin, false)
})

test('이전 세션에서 시작한 조회의 결과는 새 세션의 상태를 바꾸지 않는다', () => {
  const state = createProfileState({ sessionId: 'session-b', ...EMPTY, hasSession: true })
  assert.equal(settleProfileState(state, 'session-a', { nickname: '관리자 A', isAdmin: true }), state)
  assert.equal(settleProfileState(state, 'session-a', null), state)
})

test('조회에 실패하면 오류로 두고, 다시 시도하면 조회 중으로 돌아간다', () => {
  const empty = { sessionId: 'session-a', ...EMPTY, hasSession: true }
  const failed = settleProfileState(createProfileState(empty), 'session-a', null)
  assert.equal(failed.status, 'error')
  // 실패한 뒤 토큰만 갱신되면 저절로 다시 부르지 않는다.
  assert.equal(syncProfileState(failed, empty), failed)
  assert.equal(retryProfileState(failed).status, 'loading')
})
