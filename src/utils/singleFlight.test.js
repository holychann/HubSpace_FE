import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AuthSessionChangedError } from './authRefresh.js'
import { createSessionSingleFlight, createSingleFlight } from './singleFlight.js'

test('같은 키의 요청이 진행 중이면 새로 보내지 않고 결과를 함께 받는다', async () => {
  const singleFlight = createSingleFlight()
  let calls = 0
  let finish
  const start = () => {
    calls += 1
    return new Promise((resolve) => {
      finish = resolve
    })
  }

  const first = singleFlight('/user', start)
  const second = singleFlight('/user', start)
  finish('ok')
  assert.deepEqual(await Promise.all([first, second]), ['ok', 'ok'])
  assert.equal(calls, 1)
})

test('키가 다르면 따로 보낸다', async () => {
  const singleFlight = createSingleFlight()
  const results = await Promise.all(['a', 'b'].map((key) => singleFlight(key, async () => key)))
  assert.deepEqual(results, ['a', 'b'])
})

test('끝난 뒤에는 성공이든 실패든 새로 보낸다', async () => {
  const singleFlight = createSingleFlight()
  const outcomes = [new Error('끊김'), 'ok', 'again']
  const start = async () => {
    const next = outcomes.shift()
    if (next instanceof Error) throw next
    return next
  }

  await assert.rejects(singleFlight('/user', start), /끊김/)
  assert.equal(await singleFlight('/user', start), 'ok')
  assert.equal(await singleFlight('/user', start), 'again')
})

// 요청마다 끝내는 함수를 calls 에 남긴다.
const createDeferredStart = () => {
  const calls = []
  const start = () =>
    new Promise((resolve, reject) => {
      calls.push({ resolve, reject })
    })
  return { calls, start }
}

// 두 페이지를 잇달아 동기화하면, 첫 결과를 읽는 조회가 끝나기 전에 두 번째 동기화가 끝날 수 있다.
test('데이터가 바뀌면 그 전에 보낸 조회에 합류하지 않고, 끝나길 기다렸다가 한 번만 새로 보낸다', async () => {
  const singleFlight = createSingleFlight()
  const { calls, start } = createDeferredStart()

  const before = singleFlight('/v1/admin/pages', start)
  singleFlight.expire()
  const after = singleFlight('/v1/admin/pages', start)
  const joined = singleFlight('/v1/admin/pages', start)
  // 같은 요청을 겹쳐 보내면 막히므로 아직 보내지 않는다.
  assert.equal(calls.length, 1)

  calls[0].resolve('바뀌기 전')
  assert.equal(await before, '바뀌기 전')
  await new Promise((resolve) => setTimeout(resolve))
  assert.equal(calls.length, 2)
  calls[1].resolve('바뀐 뒤')
  assert.deepEqual(await Promise.all([after, joined]), ['바뀐 뒤', '바뀐 뒤'])
  assert.equal(calls.length, 2)
})

test('바뀌기 전에 보낸 조회가 실패해도 새로 보낸다', async () => {
  const singleFlight = createSessionSingleFlight(() => 'session-a')
  const { calls, start } = createDeferredStart()

  const before = singleFlight('/v1/admin/issue-count', start)
  singleFlight.expire()
  const after = singleFlight('/v1/admin/issue-count', start)
  calls[0].reject(new Error('끊김'))
  await assert.rejects(before, /끊김/)
  await new Promise((resolve) => setTimeout(resolve))
  calls[1].resolve('바뀐 뒤')
  assert.equal(await after, '바뀐 뒤')
})

test('세션이 바뀐 뒤의 같은 조회는 이전 세션의 요청에 합류하지 않는다', async () => {
  let sessionId = 'session-a'
  const singleFlight = createSessionSingleFlight(() => sessionId)
  const { calls, start } = createDeferredStart()

  const previous = singleFlight('/user', start)
  sessionId = 'session-b'
  const current = singleFlight('/user', start)
  const joined = singleFlight('/user', start)
  assert.equal(calls.length, 2)

  calls[1].resolve('관리자 B')
  assert.deepEqual(await Promise.all([current, joined]), ['관리자 B', '관리자 B'])
  calls[0].resolve('관리자 A')
  await assert.rejects(previous, AuthSessionChangedError)
})

// 보내면 이전 화면의 조회가 새 계정의 토큰으로 나가고, 새 계정의 같은 조회는 createApiClient.js 의 중복 요청 차단에 막힌다.
test('앞선 조회를 기다리는 동안 세션이 바뀌면 기다리던 조회를 보내지 않는다', async () => {
  for (const settle of ['resolve', 'reject']) {
    let sessionId = 'session-a'
    const singleFlight = createSessionSingleFlight(() => sessionId)
    const { calls, start } = createDeferredStart()
    const waitingCalls = []
    const startWaiting = async () => waitingCalls.push('sent')

    const before = singleFlight('/v1/admin/pages', start)
    singleFlight.expire()
    const waiting = singleFlight('/v1/admin/pages', startWaiting)
    const joined = singleFlight('/v1/admin/pages', startWaiting)
    sessionId = 'session-b'

    calls[0][settle](new Error('이전 관리자의 응답'))
    await assert.rejects(before, AuthSessionChangedError)
    await assert.rejects(waiting, AuthSessionChangedError)
    await assert.rejects(joined, AuthSessionChangedError)
    assert.deepEqual(waitingCalls, [])

    const current = singleFlight('/v1/admin/pages', start)
    assert.equal(calls.length, 2)
    calls[1].resolve('관리자 B의 목록')
    assert.equal(await current, '관리자 B의 목록')
  }
})

test('응답을 기다리는 동안 세션이 바뀌면 성공이든 실패든 결과를 버린다', async () => {
  let sessionId = 'session-a'
  const singleFlight = createSessionSingleFlight(() => sessionId)
  const { calls, start } = createDeferredStart()

  const succeeded = singleFlight('/v1/admin/members', start)
  const failed = singleFlight('/v1/admin/logs', start)
  // 로그아웃하면 새 id 가, 저장소가 통째로 비워지면 null 이 된다.
  sessionId = null
  calls[0].resolve({ content: ['이전 관리자가 부른 목록'] })
  calls[1].reject(new Error('이전 관리자가 받은 오류'))

  await assert.rejects(succeeded, AuthSessionChangedError)
  await assert.rejects(failed, AuthSessionChangedError)
})

test('세션이 그대로면 결과와 오류를 그대로 넘긴다', async () => {
  const singleFlight = createSessionSingleFlight(() => 'session-a')
  assert.equal(await singleFlight('/user', async () => 'ok'), 'ok')
  await assert.rejects(
    singleFlight('/user', async () => {
      throw new Error('끊김')
    }),
    /끊김/,
  )
})
