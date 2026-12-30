import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CREATE_TIMEOUT_MESSAGE,
  getCreateErrorToastMs,
  OFFLINE_MESSAGE,
} from '../../../apis/requestTimeout.js'
import { AuthUnauthorizedError } from '../../../utils/authRefresh.js'
import {
  FILE_CREATE_FAILED_MESSAGE,
  getFileCreateErrorMessage,
  submitFileEvent,
} from './fileEventCreate.js'

// 전송 결과와 캐시 무효화 호출 횟수를 함께 확인한다.
const run = (send) => {
  const calls = { invalidate: 0 }
  const promise = submitFileEvent({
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

test('success: true 응답이면 응답을 그대로 돌려주고 목록 캐시를 한 번 비운다', async () => {
  const response = { success: true, data: { eventId: 1 } }
  const { promise, calls } = run(async () => response)

  assert.equal(await promise, response)
  assert.equal(calls.invalidate, 1)
})

test('HTTP 200 success: false 응답은 서버 메시지와 errorCode 로 실패하고 캐시를 비우지 않는다', async () => {
  const { promise, calls } = run(async () => ({
    success: false,
    error: { errorCode: 'FILE-400', errorMessage: '파일 형식이 올바르지 않습니다.' },
  }))

  await assert.rejects(promise, (error) => {
    assert.equal(error.message, '파일 형식이 올바르지 않습니다.')
    assert.equal(error.errorCode, 'FILE-400')
    return true
  })
  assert.equal(calls.invalidate, 0)
})

test('success: false 인데 서버 메시지가 없으면 기본 실패 문구로 실패한다', async () => {
  const { promise, calls } = run(async () => ({ success: false }))

  await assert.rejects(promise, { message: FILE_CREATE_FAILED_MESSAGE })
  assert.equal(calls.invalidate, 0)
})

for (const [label, response] of [
  ['빈 객체', {}],
  ['null', null],
  ['undefined', undefined],
  ['문자열', '<html>OK</html>'],
  ['success 가 문자열 true', { success: 'true', data: { eventId: 1 } }],
]) {
  test(`HTTP 200 이지만 success: true 가 아닌 응답(${label})은 기본 문구로 실패하고 캐시를 비우지 않는다`, async () => {
    const { promise, calls } = run(async () => response)

    await assert.rejects(promise, (error) => {
      assert.equal(error.message, FILE_CREATE_FAILED_MESSAGE)
      assert.equal(error.errorCode, undefined)
      return true
    })
    assert.equal(calls.invalidate, 0)
  })
}

test('4xx 응답 본문 { errorCode, errorMessage } 는 서버 메시지와 errorCode 로 바꾸고 원본 오류를 cause 로 남긴다', async () => {
  const original = httpError(400, {
    errorCode: 'COMMON-400',
    errorMessage: '조회 항목은 2개 이상 선택해야 합니다.',
  })
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => {
    assert.notEqual(error, original)
    assert.equal(error.message, '조회 항목은 2개 이상 선택해야 합니다.')
    assert.equal(error.errorCode, 'COMMON-400')
    assert.equal(error.cause, original)
    return true
  })
  assert.equal(calls.invalidate, 0)
})

test('5xx 응답 본문 { success: false, error } 도 서버 메시지와 errorCode 로 바꾼다', async () => {
  const original = httpError(500, {
    success: false,
    error: { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류가 발생했습니다.' },
  })
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => {
    assert.equal(error.message, '서버 내부 오류가 발생했습니다.')
    assert.equal(getCreateErrorToastMs(error), 2000)
    assert.equal(error.errorCode, 'COMMON-500')
    assert.equal(error.cause, original)
    return true
  })
  assert.equal(calls.invalidate, 0)
})

test('오류 응답 본문에 errorMessage 만 있어도 그 메시지로 바꾼다', async () => {
  const { promise } = run(async () => {
    throw httpError(413, { errorMessage: '파일이 너무 큽니다.' })
  })

  await assert.rejects(promise, { message: '파일이 너무 큽니다.' })
})

test('오류 응답 본문에 메시지가 없으면 기본 문구로 바꾼다', async () => {
  const { promise } = run(async () => {
    throw httpError(500, { errorCode: 'COMMON-500' })
  })

  await assert.rejects(promise, (error) => {
    assert.equal(error.message, FILE_CREATE_FAILED_MESSAGE)
    assert.equal(error.errorCode, 'COMMON-500')
    return true
  })
})

test('400 본문의 error 가 문자열이면 같은 본문의 errorMessage 를 쓴다 (파라미터 변환 실패 응답)', async () => {
  const { promise, calls } = run(async () => {
    throw httpError(400, { error: 'INVALID_PARAMETER', errorMessage: '파라미터 변환 실패' })
  })

  await assert.rejects(promise, (error) => {
    assert.equal(error.message, '파라미터 변환 실패')
    assert.equal(error.errorCode, undefined)
    return true
  })
  assert.equal(calls.invalidate, 0)
})

test('400 본문의 error 가 문자열이고 errorMessage 가 없으면 message 를 쓴다 (Spring 기본 오류 본문)', async () => {
  const { promise, calls } = run(async () => {
    throw httpError(400, { error: 'Bad Request', message: '잘못된 요청입니다.' })
  })

  await assert.rejects(promise, { message: '잘못된 요청입니다.' })
  assert.equal(calls.invalidate, 0)
})

test('errorCode 는 error 객체에 없으면 본문 최상위 값을 쓰고, 빈 문자열·비문자열은 버린다', async () => {
  const cases = [
    [{ success: false, error: { errorMessage: '중첩' }, errorCode: 'TOP-400' }, 'TOP-400'],
    [{ success: false, error: { errorCode: '', errorMessage: '중첩' }, errorCode: 'TOP-400' }, 'TOP-400'],
    [{ success: false, error: { errorCode: 400, errorMessage: '중첩' } }, undefined],
    [{ success: false, error: { errorCode: '   ', errorMessage: '중첩' } }, undefined],
  ]

  for (const [response, expected] of cases) {
    await assert.rejects(
      submitFileEvent({ send: async () => response, invalidateCache: () => {} }),
      (error) => {
        assert.equal(error.errorCode, expected)
        return true
      },
    )
  }
})

// 표준이 아닌 본문에서도 화면에는 항상 읽을 수 있는 문자열만 넘긴다.
const malformedBodies = [
  ['message 가 객체', { message: { text: '오류' } }],
  ['errorMessage 가 숫자', { errorMessage: 123 }],
  ['error.errorMessage 가 공백뿐', { error: { errorMessage: '   ' } }],
]

const assertReadableMessage = (message, expected) => {
  assert.equal(typeof message, 'string')
  assert.notEqual(message, '[object Object]')
  assert.equal(message, expected)
}

for (const [label, body] of malformedBodies) {
  test(`HTTP 200 비표준 본문(${label})은 기본 문구 문자열로 실패한다`, async () => {
    const { promise, calls } = run(async () => body)

    await assert.rejects(promise, (error) => {
      assertReadableMessage(error.message, FILE_CREATE_FAILED_MESSAGE)
      return true
    })
    assert.equal(calls.invalidate, 0)
  })

  test(`4xx 비표준 본문(${label})도 문자열 메시지로 실패한다`, async () => {
    const original = httpError(400, body)
    const { promise, calls } = run(async () => {
      throw original
    })

    await assert.rejects(promise, (error) => {
      // 구조화된 실패 본문이 아니면 원본 오류를, 맞으면 기본 문구로 바꾼 오류를 받는다.
      const expected = error === original ? original.message : FILE_CREATE_FAILED_MESSAGE
      assertReadableMessage(error.message, expected)
      return true
    })
    assert.equal(calls.invalidate, 0)
  })

  test(`화면 문구는 비표준 본문(${label})의 값을 건너뛰고 다음 유효 문자열을 고른다`, () => {
    assertReadableMessage(
      getFileCreateErrorMessage(httpError(400, body)),
      'Request failed with status code 400',
    )
    assertReadableMessage(
      getFileCreateErrorMessage({ response: { data: body } }),
      FILE_CREATE_FAILED_MESSAGE,
    )
  })
}

test('화면 문구는 오류 자체의 message 가 문자열이 아니면 기본 문구를 쓴다', () => {
  assert.equal(getFileCreateErrorMessage({ message: { text: '오류' } }), FILE_CREATE_FAILED_MESSAGE)
  assert.equal(getFileCreateErrorMessage({ message: '   ' }), FILE_CREATE_FAILED_MESSAGE)
  assert.equal(
    getFileCreateErrorMessage({ response: { data: '<html>Bad Gateway</html>' }, message: '원본' }),
    '원본',
  )
  assert.equal(
    getFileCreateErrorMessage({ response: { data: { error: 'Bad Request', errorMessage: '본문' } } }),
    '본문',
  )
})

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

    await assert.rejects(promise, (error) => {
      assert.equal(getFileCreateErrorMessage(error), CREATE_TIMEOUT_MESSAGE)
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
    assert.equal(getFileCreateErrorMessage(error), OFFLINE_MESSAGE)
    assert.equal(error.cause, original)
    assert.equal(getCreateErrorToastMs(error), 2000)
    return true
  })
  assert.equal(calls.invalidate, 0)
})

test('요청 수 제한 429 는 서버 문구로 실패하고 캐시를 비우지 않는다', async () => {
  const errorMessage = '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.'
  const original = Object.assign(
    httpError(429, { success: false, error: { errorCode: 'RATE_LIMITED', errorMessage } }),
    { isAxiosError: true },
  )
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => {
    assert.equal(getFileCreateErrorMessage(error), errorMessage)
    assert.equal(getCreateErrorToastMs(error), 2000)
    return true
  })
  assert.equal(calls.invalidate, 0)
})

test('중복 요청 차단은 원본 오류를 그대로 전파하고 캐시를 비우지 않는다', async () => {
  const original = new Error('중복 요청 차단됨')
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => error === original)
  assert.equal(getCreateErrorToastMs(original), 2000)
  assert.equal(calls.invalidate, 0)
})

test('AuthUnauthorizedError 는 원본 오류를 그대로 전파하고 캐시를 비우지 않는다', async () => {
  const original = new AuthUnauthorizedError()
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => error === original)
  assert.equal(calls.invalidate, 0)
})

test('본문이 구조화되지 않은 HTTP 오류(게이트웨이 HTML 등)는 원본 오류를 그대로 전파한다', async () => {
  const original = httpError(502, '<html>Bad Gateway</html>')
  const { promise, calls } = run(async () => {
    throw original
  })

  await assert.rejects(promise, (error) => error === original)
  assert.equal(calls.invalidate, 0)
})

test('화면 문구는 정규화된 오류 메시지를 쓰고, 없으면 응답 본문 메시지와 기본 문구 순으로 고른다', () => {
  const normalized = new Error('파일 형식이 올바르지 않습니다.')
  normalized.cause = httpError(400, { errorMessage: '파일 형식이 올바르지 않습니다.' })
  assert.equal(getFileCreateErrorMessage(normalized), '파일 형식이 올바르지 않습니다.')

  assert.equal(
    getFileCreateErrorMessage(
      httpError(400, { success: false, error: { errorMessage: '중첩 메시지' } }),
    ),
    '중첩 메시지',
  )
  assert.equal(getFileCreateErrorMessage(httpError(400, { errorMessage: '본문 메시지' })), '본문 메시지')
  assert.equal(getFileCreateErrorMessage(httpError(400, { message: '옛 메시지' })), '옛 메시지')
  assert.equal(getFileCreateErrorMessage(new Error('중복 요청 차단됨')), '중복 요청 차단됨')
  assert.equal(getFileCreateErrorMessage(null), FILE_CREATE_FAILED_MESSAGE)
  assert.equal(getFileCreateErrorMessage(new Error('')), FILE_CREATE_FAILED_MESSAGE)
})
