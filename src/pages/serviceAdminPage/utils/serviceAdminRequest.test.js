// 서버가 내는 오류 모양(API 계약 2.2절의 형식 B·V·M·T·F·E 와 Nginx 의 HTML)마다 하나씩 판정한다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { TIMEOUT_MESSAGE } from '../../../apis/requestTimeout.js'
import { AuthUnauthorizedError, AuthUnavailableError } from '../../../utils/authRefresh.js'
import { getCachedIsAdmin, getCachedNickname, saveUserProfile } from '../../../utils/nicknameCache.js'
import { loadListPage, requestServiceAdmin, ServiceAdminError } from './serviceAdminRequest.js'

const FALLBACK = '회원 정보를 불러오지 못했어요.'

beforeEach(() => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }
  saveUserProfile({ nickname: '관리자', isAdmin: true })
})

// axios 가 응답을 받고 거절한 오류
const httpError = (status, data) =>
  Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data } })

const getFailure = async (send, options = { fallbackMessage: FALLBACK }) => {
  try {
    await requestServiceAdmin(send, options)
  } catch (error) {
    assert.ok(error instanceof ServiceAdminError)
    return error
  }
  return assert.fail('실패해야 하는 요청이 성공했다')
}

const pick = ({ kind, code, message, status }) => ({ kind, code, message, status })

test('success 가 true 면 data 를 돌려준다', async () => {
  const data = { id: 12 }
  assert.equal(await requestServiceAdmin(async () => ({ success: true, data }), { fallbackMessage: FALLBACK }), data)
  // 정지·해제는 돌려줄 값이 없어 data 키가 없다.
  assert.equal(await requestServiceAdmin(async () => ({ success: true }), { fallbackMessage: FALLBACK }), undefined)
})

test('형식 B: HTTP 200 이어도 success 가 true 가 아니면 오류다', async () => {
  const error = await getFailure(async () => ({
    success: false,
    error: { errorCode: 'USER-404', errorMessage: '회원이 존재하지 않습니다.' },
  }))
  assert.deepEqual(pick(error), {
    kind: 'server',
    code: 'USER-404',
    message: '회원이 존재하지 않습니다.',
    status: 200,
  })
})

test('HTTP 200 인데 본문이 약속한 모양이 아니면 코드 없는 오류다', async () => {
  for (const body of [undefined, null, '', '<html></html>', {}, { success: 'true' }]) {
    assert.deepEqual(pick(await getFailure(async () => body)), {
      kind: 'server',
      code: null,
      message: FALLBACK,
      status: 200,
    })
  }
})

test('형식 M·F: 감싼 본문의 코드와 문구를 읽는다', async () => {
  for (const [status, errorCode, errorMessage] of [
    [400, 'COMMON-400', '잘못된 입력 값입니다.'],
    [403, 'USER-403', '이용이 정지된 계정입니다. 문의하기로 연락해 주세요.'],
  ]) {
    const error = await getFailure(async () => {
      throw httpError(status, { success: false, error: { errorCode, errorMessage } })
    })
    assert.deepEqual(pick(error), { kind: 'server', code: errorCode, message: errorMessage, status })
  }
})

test('형식 V·E: 감싸지 않은 본문의 코드와 문구를 읽는다', async () => {
  for (const [status, errorCode, errorMessage] of [
    [400, 'ADMIN-400', '사유를 1~200자로 입력해 주세요.'],
    [500, 'COMMON-500', '서버 내부 오류입니다.'],
  ]) {
    const error = await getFailure(async () => {
      throw httpError(status, { errorCode, errorMessage })
    })
    assert.deepEqual(pick(error), { kind: 'server', code: errorCode, message: errorMessage, status })
  }
})

test('형식 T: error 가 문자열이면 서버 문구 대신 기본 문구를 쓴다', async () => {
  const error = await getFailure(async () => {
    throw httpError(400, {
      error: 'INVALID_PARAMETER',
      errorMessage: "파라미터 'status'의 값이 올바르지 않습니다.",
      field: 'status',
      rejectedValue: 'FOO',
    })
  })
  assert.deepEqual(pick(error), { kind: 'server', code: null, message: FALLBACK, status: 400 })
})

test('502 HTML 본문은 코드 없는 오류다', async () => {
  const error = await getFailure(async () => {
    throw httpError(502, '<html><body>502 Bad Gateway</body></html>')
  })
  assert.deepEqual(pick(error), { kind: 'server', code: null, message: FALLBACK, status: 502 })
})

test('문구가 공백이 아닌 문자열일 때만 쓴다', async () => {
  for (const errorMessage of [undefined, null, '', '   ', 409, { reason: '정지' }, ['정지']]) {
    const error = await getFailure(async () => ({ success: false, error: { errorCode: 'ADMIN-409', errorMessage } }))
    assert.equal(error.code, 'ADMIN-409')
    assert.equal(error.message, FALLBACK)
  }
  const numericCode = await getFailure(async () => ({ success: false, error: { errorCode: 409 } }))
  assert.equal(numericCode.code, null)
})

test('504, 시간 초과, 응답 없는 네트워크 오류는 끝났는지 모르는 상태다', async () => {
  const failures = [
    httpError(504, '<html><body>504 Gateway Time-out</body></html>'),
    Object.assign(new Error(TIMEOUT_MESSAGE), { code: 'ECONNABORTED' }),
    Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }),
  ]
  for (const failure of failures) {
    const send = async () => {
      throw failure
    }
    const error = await getFailure(send)
    assert.equal(error.kind, 'unknown')
    assert.equal(error.code, null)
    assert.equal(error.message, TIMEOUT_MESSAGE)

    const custom = await getFailure(send, { fallbackMessage: FALLBACK, unknownMessage: '확인하지 못했어요.' })
    assert.equal(custom.message, '확인하지 못했어요.')
  }
})

test('진행 중인 같은 요청 때문에 막힌 것은 따로 구분한다', async () => {
  const error = await getFailure(async () => {
    throw new Error('중복 요청 차단됨')
  })
  assert.equal(error.kind, 'duplicate')
})

test('로그인 확인에 실패해 처리되지 않은 요청은 결과를 모르는 상태로 보지 않는다', async () => {
  for (const authError of [new AuthUnauthorizedError(), new AuthUnavailableError()]) {
    const error = await getFailure(async () => {
      throw authError
    })
    assert.deepEqual(pick(error), { kind: 'server', code: null, message: FALLBACK, status: null })
    assert.equal(error.cause, authError)
  }
})

test('COMMON-403 이면 저장한 관리자 여부만 내린 뒤 오류를 던진다', async () => {
  const error = await getFailure(async () => {
    throw httpError(403, {
      success: false,
      error: { errorCode: 'COMMON-403', errorMessage: '접근 권한이 없습니다.' },
    })
  })
  assert.equal(error.code, 'COMMON-403')
  assert.equal(getCachedIsAdmin(), false)
  assert.equal(getCachedNickname(), '관리자')
})

test('다른 403(대상이 관리자, 정지된 회원)에는 관리자 여부를 건드리지 않는다', async () => {
  await getFailure(async () => ({ success: false, error: { errorCode: 'ADMIN-403', errorMessage: '…' } }))
  await getFailure(async () => {
    throw httpError(403, { success: false, error: { errorCode: 'USER-403', errorMessage: '…' } })
  })
  assert.equal(getCachedIsAdmin(), true)
})

const forbidden = () =>
  httpError(403, { success: false, error: { errorCode: 'COMMON-403', errorMessage: '접근 권한이 없습니다.' } })

test('응답을 기다리는 동안 세션이 바뀌었으면 COMMON-403 이어도 새 세션의 관리자 여부를 내리지 않는다', async () => {
  let sessionId = 'session-a'
  const error = await getFailure(
    async () => {
      sessionId = 'session-b'
      throw forbidden()
    },
    { fallbackMessage: FALLBACK, getSessionId: () => sessionId },
  )
  assert.equal(error.code, 'COMMON-403')
  assert.equal(getCachedIsAdmin(), true)
})

test('세션이 그대로면 COMMON-403 에 관리자 여부를 내린다', async () => {
  await getFailure(
    async () => {
      throw forbidden()
    },
    { fallbackMessage: FALLBACK, getSessionId: () => 'session-a' },
  )
  assert.equal(getCachedIsAdmin(), false)
})

// 응답을 차례로 돌려주고 부른 횟수를 센다.
const createPageLoader = (...pages) => {
  const load = async () => {
    load.calls += 1
    return pages[load.calls - 1] ?? assert.fail('더 부르면 안 된다')
  }
  load.calls = 0
  return load
}
const EMPTY_IN_RANGE = { content: [], page: 1, totalElements: 21, totalPages: 2 }

test('범위 안의 페이지가 비어 오면 같은 페이지를 한 번 다시 부른다', async () => {
  const recovered = { content: [1], page: 1, totalElements: 21, totalPages: 2 }
  const load = createPageLoader(EMPTY_IN_RANGE, recovered)
  assert.equal(await loadListPage(load), recovered)
  assert.equal(load.calls, 2)
})

test('다시 불러도 비어 있으면 더 부르지 않고 불러오지 못한 것으로 끝낸다', async () => {
  const load = createPageLoader(EMPTY_IN_RANGE, EMPTY_IN_RANGE)
  await assert.rejects(loadListPage(load, '회원 목록을 불러오지 못했어요.'), (error) => {
    assert.ok(error instanceof ServiceAdminError)
    assert.equal(error.message, '회원 목록을 불러오지 못했어요.')
    return true
  })
  assert.equal(load.calls, 2)
})

test('다시 부른 사이 목록이 줄어 범위를 넘었으면 마지막 페이지로 옮길 수 있게 그대로 돌려준다', async () => {
  const beyondLast = { content: [], page: 1, totalElements: 20, totalPages: 1 }
  assert.equal(await loadListPage(createPageLoader(EMPTY_IN_RANGE, beyondLast)), beyondLast)
})

test('내용이 있거나 정말 비었거나 범위를 넘은 페이지는 다시 부르지 않는다', async () => {
  for (const page of [
    { content: [1], page: 0, totalElements: 1, totalPages: 1 },
    { content: [], page: 0, totalElements: 0, totalPages: 0 },
    { content: [], page: 2, totalElements: 21, totalPages: 2 },
  ]) {
    const load = createPageLoader(page)
    assert.equal(await loadListPage(load), page)
    assert.equal(load.calls, 1)
  }
})
