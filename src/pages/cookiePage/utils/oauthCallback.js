// Google 로그인에서 돌아온 /cookie 화면이 할 일을 정한다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { AuthUnauthorizedError } from '../../../utils/authRefresh.js'

export const LOGIN_CANCELLED_MESSAGE = 'Google 로그인이 취소되었습니다. 다시 로그인해주세요.'
export const ACCOUNT_LOCKED_MESSAGE = '이용이 정지된 계정입니다. 문의하기로 연락해 주세요.'

/**
 * @param search            주소의 쿼리 문자열
 * @param hasPendingConsent 폼 생성 화면에서 Google 권한을 다시 요청하고 돌아온 길인지
 * @returns 'exchange'(세션 교환) | 'accountLocked'(이용 정지) | 'consentDenied'(권한 재동의 취소) | 'loginCancelled'(첫 로그인 취소)
 */
export const getOAuthCallbackAction = ({ search, hasPendingConsent }) => {
  const oauthError = new URLSearchParams(search).get('oauthError')
  if (!oauthError) return 'exchange'
  // 정지된 계정은 권한 재동의 중이었어도 폼 생성 화면으로 돌아갈 수 없다. 모르는 값은 취소로 본다.
  if (oauthError === 'account_locked') return 'accountLocked'
  return hasPendingConsent ? 'consentDenied' : 'loginCancelled'
}

export const getLoginFailureMessage = (error) =>
  error instanceof AuthUnauthorizedError
    ? '로그인 인증에 실패했습니다. 다시 로그인해주세요.'
    : '로그인에 실패했습니다. 잠시 후 다시 시도해주세요.'

/**
 * /cookie 방문 하나를 한 번만 처리하는 함수를 만든다. 같은 방문에서 다시 부르면 처음 결과를 돌려준다.
 * OAuth 임시 쿠키는 한 번만 교환할 수 있어서, StrictMode 의 두 번째 effect 나 교환 중에 다른 화면으로 갔다가
 * 뒤로 가기로 돌아온 화면이 다시 교환하면 로그인에 성공하고도 실패로 안내한다.
 * @param exchange          세션 교환 요청
 * @param hasPendingConsent 권한을 다시 요청하고 돌아온 길인지 확인하는 함수
 * @param consumeReturnPath 권한 요청 전 화면의 경로를 꺼내고 지우는 함수
 * @returns (visitKey, search) => Promise<{ to, errorMessage? }>. visitKey 는 방문마다 다른 값(location.key)이다
 */
export const createOAuthCallbackHandler = ({ exchange, hasPendingConsent, consumeReturnPath }) => {
  const visits = new Map()

  const handle = async (search) => {
    const action = getOAuthCallbackAction({ search, hasPendingConsent: hasPendingConsent() })
    if (action === 'accountLocked') {
      // 남겨 두면 다음 로그인이 끝난 뒤 이전에 하던 권한 요청으로 돌아간다.
      consumeReturnPath()
      return { to: '/login', errorMessage: ACCOUNT_LOCKED_MESSAGE }
    }
    if (action === 'consentDenied') {
      return { to: `${consumeReturnPath() || '/newform'}?googleConsent=denied` }
    }
    if (action === 'loginCancelled') return { to: '/login', errorMessage: LOGIN_CANCELLED_MESSAGE }

    try {
      await exchange()
      const returnPath = consumeReturnPath()
      return { to: returnPath ? `${returnPath}?googleConsent=success` : '/dashboard' }
    } catch (error) {
      return { to: '/login', errorMessage: getLoginFailureMessage(error) }
    }
  }

  return (visitKey, search) => {
    if (!visits.has(visitKey)) visits.set(visitKey, handle(search))
    return visits.get(visitKey)
  }
}
