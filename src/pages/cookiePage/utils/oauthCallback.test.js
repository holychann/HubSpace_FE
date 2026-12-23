import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACCOUNT_LOCKED_MESSAGE,
  createOAuthCallbackHandler,
  getLoginFailureMessage,
  getOAuthCallbackAction,
  LOGIN_CANCELLED_MESSAGE,
} from './oauthCallback.js'
import { AuthUnauthorizedError, AuthUnavailableError } from '../../../utils/authRefresh.js'

test('오류 없이 돌아오면 세션을 교환한다', () => {
  for (const search of ['', '?', '?code=abc', '?oauthError=']) {
    for (const hasPendingConsent of [true, false]) {
      assert.equal(getOAuthCallbackAction({ search, hasPendingConsent }), 'exchange')
    }
  }
})

test('첫 로그인을 취소하고 돌아오면 교환하지 않고 취소를 알린다', () => {
  assert.equal(
    getOAuthCallbackAction({ search: '?oauthError=access_denied', hasPendingConsent: false }),
    'loginCancelled',
  )
})

test('권한 재동의를 취소하고 돌아오면 폼 생성 화면으로 돌려보낸다', () => {
  assert.equal(
    getOAuthCallbackAction({ search: '?oauthError=access_denied', hasPendingConsent: true }),
    'consentDenied',
  )
})

test('정지된 계정은 권한 재동의 중이었는지와 관계없이 먼저 판정한다', () => {
  for (const hasPendingConsent of [true, false]) {
    assert.equal(
      getOAuthCallbackAction({ search: '?oauthError=account_locked', hasPendingConsent }),
      'accountLocked',
    )
  }
})

test('모르는 오류 값은 지금처럼 취소로 본다', () => {
  const search = '?oauthError=login_failed'
  assert.equal(getOAuthCallbackAction({ search, hasPendingConsent: false }), 'loginCancelled')
  assert.equal(getOAuthCallbackAction({ search, hasPendingConsent: true }), 'consentDenied')
})

test('교환 실패 문구는 서버가 거부한 경우(401)와 일시 오류를 구분한다', () => {
  assert.match(getLoginFailureMessage(new AuthUnauthorizedError()), /인증에 실패/)
  assert.match(getLoginFailureMessage(new AuthUnavailableError()), /잠시 후 다시 시도/)
  assert.match(getLoginFailureMessage(new Error('Network Error')), /잠시 후 다시 시도/)
})

// exchanges 에서 교환 결과를 하나씩 꺼내 쓴다. Error 면 실패다. 임시 쿠키처럼 다 쓴 뒤에 또 교환하면 401 로 실패한다.
const setup = ({ exchanges = [], returnPath = null } = {}) => {
  const calls = { exchange: 0 }
  const storage = { returnPath }
  const handle = createOAuthCallbackHandler({
    exchange: async () => {
      calls.exchange += 1
      const result = exchanges.length > 0 ? exchanges.shift() : new AuthUnauthorizedError()
      if (result instanceof Error) throw result
    },
    hasPendingConsent: () => storage.returnPath !== null,
    consumeReturnPath: () => {
      const path = storage.returnPath
      storage.returnPath = null
      return path
    },
  })
  return { handle, calls, storage }
}

test('같은 방문에서 여러 번 불러도 한 번만 교환하고 같은 결과를 돌려준다', async () => {
  const { handle, calls } = setup({ exchanges: ['ok'] })

  // 교환이 끝나기 전(StrictMode, 교환 중 복귀)과 끝난 뒤(늦은 복귀)를 모두 본다.
  const first = handle('visit-1', '')
  const second = handle('visit-1', '')
  assert.deepEqual(await first, { to: '/dashboard' })
  assert.deepEqual(await second, { to: '/dashboard' })
  assert.deepEqual(await handle('visit-1', ''), { to: '/dashboard' })
  assert.equal(calls.exchange, 1)
})

test('교환에 실패한 방문도 다시 교환하지 않고 같은 안내를 돌려준다', async () => {
  const { handle, calls } = setup({ exchanges: [new AuthUnavailableError(), 'ok'] })
  const failure = { to: '/login', errorMessage: getLoginFailureMessage(new AuthUnavailableError()) }

  assert.deepEqual(await handle('visit-1', ''), failure)
  assert.deepEqual(await handle('visit-1', ''), failure)
  assert.equal(calls.exchange, 1)
})

test('새로 로그인해 돌아온 방문은 다시 교환한다', async () => {
  const { handle, calls } = setup({ exchanges: [new AuthUnauthorizedError(), 'ok'] })

  assert.equal((await handle('visit-1', '')).to, '/login')
  assert.deepEqual(await handle('visit-2', ''), { to: '/dashboard' })
  assert.equal(calls.exchange, 2)
})

test('권한을 다시 요청하고 돌아온 방문은 경로를 꺼낸 뒤에 다시 불러도 폼 생성 화면으로 보낸다', async () => {
  const granted = setup({ exchanges: ['ok'], returnPath: '/newform' })
  const denied = setup({ returnPath: '/newform' })

  for (let i = 0; i < 2; i += 1) {
    assert.deepEqual(await granted.handle('visit-1', ''), { to: '/newform?googleConsent=success' })
    assert.deepEqual(await denied.handle('visit-1', '?oauthError=access_denied'), {
      to: '/newform?googleConsent=denied',
    })
  }
  assert.equal(granted.calls.exchange, 1)
  assert.equal(denied.calls.exchange, 0)
})

test('첫 로그인을 취소한 방문은 교환하지 않고 취소 안내와 함께 로그인 화면으로 보낸다', async () => {
  const { handle, calls } = setup()

  assert.deepEqual(await handle('visit-1', '?oauthError=access_denied'), {
    to: '/login',
    errorMessage: LOGIN_CANCELLED_MESSAGE,
  })
  assert.equal(calls.exchange, 0)
})

test('정지된 계정은 교환하지 않고, 재동의 경로를 비운 뒤 정지 안내와 함께 로그인 화면으로 보낸다', async () => {
  for (const returnPath of [null, '/newform']) {
    const { handle, calls, storage } = setup({ returnPath })

    assert.deepEqual(await handle('visit-1', '?oauthError=account_locked'), {
      to: '/login',
      errorMessage: ACCOUNT_LOCKED_MESSAGE,
    })
    assert.equal(storage.returnPath, null)
    assert.equal(calls.exchange, 0)
  }
  assert.equal(ACCOUNT_LOCKED_MESSAGE, '이용이 정지된 계정입니다. 문의하기로 연락해 주세요.')
})
