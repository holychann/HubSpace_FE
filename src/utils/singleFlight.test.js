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
