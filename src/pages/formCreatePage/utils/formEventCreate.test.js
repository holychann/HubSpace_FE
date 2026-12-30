import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CREATE_TIMEOUT_MESSAGE,
  getCreateErrorToastMs,
  OFFLINE_MESSAGE,
} from '../../../apis/requestTimeout.js'
import { AuthUnauthorizedError } from '../../../utils/authRefresh.js'
import { submitFormEvent } from './formEventCreate.js'

// 전송 결과와 캐시 무효화 호출 횟수를 함께 확인한다.
const run = (send) => {
  const calls = { invalidate: 0 }
  const promise = submitFormEvent({
    send,
    invalidateCache: () => {
      calls.invalidate += 1
    },
  })
  return { promise, calls }
}

// axios 가 4xx/5xx 응답에서 던지는 오류 모양
const httpError = (status, data) => {
  const error = new Error(`Request failed with status code ${status}`)
  error.response = { status, data }
  return error
}

test('성공 응답이면 응답을 그대로 돌려주고 목록 캐시를 한 번 비운다', async () => {
  const response = { success: true, data: { formUrl: 'https://docs.google.com/forms/d/1' } }
  const { promise, calls } = run(async () => response)

  assert.equal(await promise, response)
  assert.equal(calls.invalidate, 1)
})

test('HTTP 200 success: false 응답은 서버 메시지와 errorCode 로 실패하고 캐시를 비우지 않는다', async () => {
  const { promise, calls } = run(async () => ({
    success: false,
    error: { errorCode: 'GOOGLE-403', errorMessage: 'Google 권한이 필요합니다.' },
  }))

  await assert.rejects(promise, { message: 'Google 권한이 필요합니다.', errorCode: 'GOOGLE-403' })
  assert.equal(calls.invalidate, 0)
})

for (const [status, errorCode, errorMessage] of [
  [400, 'COMMON-400', '조회 항목은 2개 이상 선택해야 합니다.'],
  [500, 'COMMON-500', '서버 내부 오류가 발생했습니다.'],
  [429, 'RATE_LIMITED', '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.'],
]) {
  test(`${status} 응답에 서버 실패 본문이 있으면 서버 메시지와 errorCode 로 실패하고 캐시를 비우지 않는다`, async () => {
    const original = httpError(status, { success: false, error: { errorCode, errorMessage } })
    const { promise, calls } = run(async () => {
      throw original
    })

    await assert.rejects(promise, (error) => {
      assert.equal(error.message, errorMessage)
      assert.equal(error.errorCode, errorCode)
      assert.equal(error.cause, original)
      assert.equal(getCreateErrorToastMs(error), 2000)
      return true
    })
    assert.equal(calls.invalidate, 0)
  })
}

for (const [label, original] of [
  [
    '응답 없는 네트워크 오류',
    Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' }),
  ],
  ['본문이 HTML 인 504', httpError(504, '<html>504 Gateway Time-out</html>')],
  ['시간 초과', Object.assign(new Error(CREATE_TIMEOUT_MESSAGE), { isAxiosError: true, code: 'ECONNABORTED' })],
]) {
  test(`${label}는 서버에서는 만들어졌을 수 있어 생성 여부를 모른다고 안내하고 목록 캐시를 비운다`, async () => {
    const { promise, calls } = run(async () => {
      throw original
    })

    // 화면은 오류의 message 를 토스트에 그대로 보인다.
    await assert.rejects(promise, (error) => {
      assert.equal(error.message, CREATE_TIMEOUT_MESSAGE)
      assert.equal(error.cause, original)
      assert.equal(getCreateErrorToastMs(error), 5000)
      return true
    })
    assert.equal(calls.invalidate, 1)
  })
}

test('보낼 때 이미 오프라인이었으면 만들어지지 않았으므로 연결을 확인하게 하고 캐시를 비우지 않는다', async () => {
  const original = Object.assign(new Error('Network Error'), {
    isAxiosError: true,
    code: 'ERR_NETWORK',
    config: { _sentOffline: true, _failedAfterMs: 10 },
  })
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => {
    assert.equal(error.message, OFFLINE_MESSAGE)
    assert.equal(error.cause, original)
    assert.equal(getCreateErrorToastMs(error), 2000)
    return true
  })
  assert.equal(calls.invalidate, 0)
})

for (const [label, original] of [
  ['중복 요청 차단', new Error('중복 요청 차단됨')],
  ['인증 만료', new AuthUnauthorizedError()],
]) {
  test(`원본 오류를 그대로 전파하고 캐시를 비우지 않는다: ${label}`, async () => {
    const { promise, calls } = run(async () => {
      throw original
    })

    await assert.rejects(promise, (error) => error === original)
    assert.equal(calls.invalidate, 0)
  })
}
