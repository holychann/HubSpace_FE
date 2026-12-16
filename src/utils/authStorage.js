import { clearEventListCache } from './eventListCache.js'
import { getTokenExpiresAt, REFRESH_THRESHOLD_MS } from './authToken.js'
import { clearNicknameCache } from './nicknameCache.js'

const ACCESS_TOKEN_KEY = 'accessToken'
const REFRESH_TOKEN_KEY = 'refreshToken'
const EXPIRES_AT_KEY = 'authExpiresAt'
// 로그인·세션 삭제마다 바뀐다. 이전 세션의 늦은 응답이 새 세션을 덮어쓰지 않게 비교한다.
const SESSION_ID_KEY = 'authSessionId'
const AUTH_EVENT_NAME = 'auth-session-changed'

// 백엔드 access token 만료 시간 기준. 토큰의 exp 를 읽지 못할 때만 쓴다.
const SESSION_DURATION_MS = 60 * 60 * 1000

const PUBLIC_PATHS = ['/', '/login', '/cookie', '/search', '/result', '/privacy', '/terms']

const emitAuthChange = () => {
  window.dispatchEvent(new Event(AUTH_EVENT_NAME))
}

export const isProtectedPath = (pathname = window.location.pathname) =>
  !PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))

// 소셜 로그인 직후 OAuth 임시 쿠키를 교환하는 화면. exchange 가 먼저 끝나야 하므로 여기서는 refresh 하지 않는다.
export const isExchangePath = (pathname = window.location.pathname) => pathname === '/cookie'

// 다른 탭에서 로그인·로그아웃해 세션 id 가 바뀌거나 저장소가 통째로 지워지면(key null) 이 탭의 이벤트 목록 캐시를 버린다.
// 같은 세션의 토큰 갱신에는 버리지 않는다. 갱신 한 번에 storage 이벤트가 키마다 따로 와서,
// 첫 이벤트로 다시 조회하던 요청이 다음 이벤트의 같은 조회와 겹쳐 중복 요청 차단에 걸리고 목록이 사라졌다.
window.addEventListener('storage', (e) => {
  if (e.key === null || e.key === SESSION_ID_KEY) {
    clearEventListCache()
  }
})

// 토큰만 쓴다. 세션 변경 알림은 부르는 쪽이 쓰기를 모두 마친 뒤 한 번 보낸다.
const writeAuthTokens = ({ accessToken, refreshToken }) => {
  if (accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  }

  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  }

  // 만료 판단은 토큰의 exp 로 한다. authExpiresAt 은 보조 정보로만 남긴다.
  localStorage.setItem(
    EXPIRES_AT_KEY,
    String(getTokenExpiresAt(localStorage.getItem(ACCESS_TOKEN_KEY)) || Date.now() + SESSION_DURATION_MS),
  )
}

// 이전 세션의 캐시와 토큰을 지운 뒤 새 세션 id 를 쓴다. 로그인·로그아웃이 같이 쓴다.
// 다른 탭은 이 쓰기를 한 키씩 쓴 순서대로 보므로, 토큰을 먼저 지워야 이전 세션 id 와 새 토큰이나
// 새 세션 id 와 이전 토큰이 함께 보이는 순간이 없다. 토큰이 없는 동안의 요청은 갱신 잠금을 기다려 세션 변경을 알아챈다.
const startEmptySession = () => {
  clearEventListCache()
  clearNicknameCache()
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(EXPIRES_AT_KEY)
  localStorage.setItem(SESSION_ID_KEY, crypto.randomUUID())
}

// 새 로그인은 다른 계정일 수 있으므로 이전 세션의 이벤트 목록·닉네임 캐시를 비운다.
export const setAuthSession = (session) => {
  startEmptySession()
  writeAuthTokens(session)
  emitAuthChange()
}

export const clearAuthSession = () => {
  startEmptySession()
  emitAuthChange()
}

export const getAuthSessionId = () => localStorage.getItem(SESSION_ID_KEY)

// 만료됐어도 지우지 않고 돌려준다. 만료 여부와 갱신은 호출하는 쪽이 판단한다.
export const getStoredAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY)

export const getAuthExpiresAt = () =>
  getTokenExpiresAt(getStoredAccessToken()) || Number(localStorage.getItem(EXPIRES_AT_KEY) || 0)

export const isAuthExpired = () => {
  const expiresAt = getAuthExpiresAt()
  if (!expiresAt) return true
  return Date.now() >= expiresAt
}

export const getRemainingSessionTime = () => {
  const expiresAt = getAuthExpiresAt()
  if (!expiresAt) return 0
  return Math.max(expiresAt - Date.now(), 0)
}

export const getRefreshDelay = () => {
  const remainingTime = getRemainingSessionTime()
  if (remainingTime <= 0) return 0
  return Math.max(remainingTime - REFRESH_THRESHOLD_MS, 0)
}

// 만료된 토큰이면 null. 세션은 지우지 않는다(refresh 쿠키로 복구할 수 있다).
export const getAccessToken = () => {
  const accessToken = getStoredAccessToken()
  if (!accessToken || isAuthExpired()) return null
  return accessToken
}

export const hasValidSession = () => !!getAccessToken()

export const refreshAuthSession = (accessToken) => {
  if (!accessToken) return

  // 같은 세션의 토큰 갱신이므로 이벤트 목록 캐시는 유지한다.
  writeAuthTokens({
    accessToken,
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
  })
  emitAuthChange()
}

export const getAuthEventName = () => AUTH_EVENT_NAME

// 목록을 불러오지 못한 화면이 인증 복구를 기다릴 때 쓴다. 이 탭의 로그인·갱신 알림이나 다른 탭에서 새 access 토큰이
// 쓰인 뒤에 쓸 수 있는 토큰이 있으면 onRecovered 를 부른다. 정리 함수를 돌려준다.
// 다른 탭의 갱신·로그인 한 번은 키마다 storage 이벤트가 따로 오므로 새 access 토큰이 쓰인 이벤트만 본다.
// access 토큰 삭제나 저장소 전체 삭제(key null)도 보면, 다른 탭 로그인 중 이전 토큰이 아직 보이는 사이에 다시 조회하게 된다.
export const subscribeAuthRecovery = (onRecovered) => {
  const onChange = (e) => {
    if (e.type === 'storage' && !(e.key === ACCESS_TOKEN_KEY && e.newValue)) return
    if (hasValidSession()) onRecovered()
  }
  window.addEventListener(AUTH_EVENT_NAME, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(AUTH_EVENT_NAME, onChange)
    window.removeEventListener('storage', onChange)
  }
}
