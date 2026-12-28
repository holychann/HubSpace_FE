const GOOGLE_CONSENT_DRAFT_KEY = 'googleConsentFormDraft'
const GOOGLE_CONSENT_RETURN_PATH_KEY = 'googleConsentReturnPath'

// 권한을 받고 돌아올 수 있는 화면. 저장소 값은 누구나 고칠 수 있으므로 이 목록에 있을 때만 쓴다.
// oauthCallback.js 가 뒤에 ?googleConsent=… 를 붙이므로 쿼리나 # 이 있는 주소는 받지 않는다.
const RETURN_PATHS = ['/newform', '/newsheet', '/dashboard']
const EDIT_SHEET_PATH = /^\/editsheet\/\d+$/

const isReturnPath = (path) => RETURN_PATHS.includes(path) || EDIT_SHEET_PATH.test(path)

export const saveGoogleConsentRequest = (draft, returnPath = '/newform') => {
  sessionStorage.setItem(GOOGLE_CONSENT_DRAFT_KEY, JSON.stringify(draft))
  sessionStorage.setItem(GOOGLE_CONSENT_RETURN_PATH_KEY, returnPath)
}

export const consumeGoogleConsentDraft = () => {
  const storedDraft = sessionStorage.getItem(GOOGLE_CONSENT_DRAFT_KEY)
  sessionStorage.removeItem(GOOGLE_CONSENT_DRAFT_KEY)

  if (!storedDraft) return null

  try {
    return JSON.parse(storedDraft)
  } catch {
    return null
  }
}

export const consumeGoogleConsentReturnPath = () => {
  const returnPath = sessionStorage.getItem(GOOGLE_CONSENT_RETURN_PATH_KEY)
  sessionStorage.removeItem(GOOGLE_CONSENT_RETURN_PATH_KEY)
  return isReturnPath(returnPath) ? returnPath : null
}

export const hasPendingGoogleConsent = () =>
  sessionStorage.getItem(GOOGLE_CONSENT_RETURN_PATH_KEY) !== null
