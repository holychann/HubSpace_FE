// 이 파일이 쓰는 키는 모두 이 글자로 시작한다. clearGoogleConsentRequests 가 이 글자로 찾아 지운다.
const KEY_PREFIX = 'googleConsent'
const GOOGLE_CONSENT_DRAFT_KEY = 'googleConsentDraft'
const GOOGLE_CONSENT_RETURN_PATH_KEY = 'googleConsentReturnPath'

// 권한을 받고 돌아올 수 있는 화면. 저장소 값은 누구나 고칠 수 있으므로 이 목록에 있을 때만 쓴다.
// oauthCallback.js 가 뒤에 ?googleConsent=… 를 붙이므로 쿼리나 # 이 있는 주소는 받지 않는다.
const RETURN_PATHS = ['/newform', '/newsheet', '/dashboard']
const EDIT_SHEET_PATH = /^\/editsheet\/\d+$/

const isReturnPath = (path) => RETURN_PATHS.includes(path) || EDIT_SHEET_PATH.test(path)

// 입력값은 돌아올 화면마다 따로 둔다. 권한을 받으러 갔다가 그만두고 다른 화면을 열면 그 화면에 들어가지 않는다.
const getDraftKey = (returnPath) => `${GOOGLE_CONSENT_DRAFT_KEY}:${returnPath}`

export const saveGoogleConsentRequest = (draft, returnPath = '/newform') => {
  sessionStorage.setItem(getDraftKey(returnPath), JSON.stringify(draft))
  sessionStorage.setItem(GOOGLE_CONSENT_RETURN_PATH_KEY, returnPath)
}

// 지우지 않고 읽기만 한다. 첫 렌더에서 값을 채울 때 쓰고, 지우는 일은 effect 에서 consumeGoogleConsentDraft 로 한다.
export const readGoogleConsentDraft = (returnPath = '/newform') => {
  const storedDraft = sessionStorage.getItem(getDraftKey(returnPath))
  if (!storedDraft) return null

  try {
    return JSON.parse(storedDraft)
  } catch {
    return null
  }
}

export const consumeGoogleConsentDraft = (returnPath = '/newform') => {
  const draft = readGoogleConsentDraft(returnPath)
  sessionStorage.removeItem(getDraftKey(returnPath))
  return draft
}

export const consumeGoogleConsentReturnPath = () => {
  const returnPath = sessionStorage.getItem(GOOGLE_CONSENT_RETURN_PATH_KEY)
  sessionStorage.removeItem(GOOGLE_CONSENT_RETURN_PATH_KEY)
  return isReturnPath(returnPath) ? returnPath : null
}

export const hasPendingGoogleConsent = () =>
  sessionStorage.getItem(GOOGLE_CONSENT_RETURN_PATH_KEY) !== null

/**
 * 권한을 받으러 갔다가 돌아오지 않은 기록을 모두 지운다. 보통 로그인을 시작할 때 부른다.
 * 남아 있으면 같은 탭에서 로그인한 다른 계정이 앞 계정이 하던 화면과 입력값을 이어받는다.
 */
export const clearGoogleConsentRequests = () => {
  const keys = Array.from({ length: sessionStorage.length }, (_, index) =>
    sessionStorage.key(index),
  )
  keys.filter((key) => key.startsWith(KEY_PREFIX)).forEach((key) => sessionStorage.removeItem(key))
}
