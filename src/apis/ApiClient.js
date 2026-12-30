import axios from 'axios'
import { toast } from 'sonner'
import {
  clearAuthSession,
  getAuthSessionId,
  getStoredAccessToken,
  hasValidSession,
  isProtectedPath,
  refreshAuthSession,
  setAuthSession,
} from '../utils/authStorage'
import { AuthUnauthorizedError, createAuthRefresher } from '../utils/authRefresh'
import { isLocalPreviewMode } from '../mocks/localPreview'
import { createApiClient } from './createApiClient'
import { createMaintenanceState, isMaintenanceResponse } from './maintenance'

// ------------------------------
// Refresh Token 로직
// ------------------------------
// 실패해도 reject 하지 않고 상태 코드를 돌려준다. 네트워크 오류·타임아웃만 reject 되어 재시도 대상이 된다.
const postAuth = (path, { timeoutMs }) =>
  axios
    .post(
      `${import.meta.env.VITE_SERVER_DOMAIN}${path}`,
      {},
      {
        withCredentials: true,
        headers: { 'Content-Type': 'application/json' },
        timeout: timeoutMs,
        validateStatus: () => true,
      },
    )
    .then((res) => ({
      status: res.status,
      accessToken: res.data?.accessToken,
      maintenance: isMaintenanceResponse(res),
    }))

export const authRefresher = createAuthRefresher({
  session: {
    getAccessToken: getStoredAccessToken,
    getEpoch: getAuthSessionId,
    saveAccessToken: refreshAuthSession,
    startSession: (accessToken) => setAuthSession({ accessToken }),
    clear: clearAuthSession,
  },
  transport: {
    refresh: (options) => postAuth('/jwt/refresh', options),
    exchange: (options) => postAuth('/jwt/exchange', options),
  },
  locks: navigator.locks,
  sleep: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)),
})

export const recoverAuthSession = () => authRefresher.recover()
export const exchangeAuthSession = () => authRefresher.exchange()

// 서버의 refresh 토큰을 지운 뒤 이 브라우저의 세션을 비운다. 서버 요청이 실패해도 로그아웃은 진행한다.
// 이때 refresh 쿠키는 서버에 남아 있어, 관리 화면에 다시 들어가면 그 쿠키로 로그인이 이어질 수 있다.
export const logout = async () => {
  if (!isLocalPreviewMode) {
    await postAuth('/logout', { timeoutMs: 5000 }).catch(() => {})
  }
  clearAuthSession()
}

// 401 로 세션이 지워졌을 때만 로그인 화면으로 보낸다. 일시 오류는 화면이 재시도 안내를 띄운다.
// 그 사이 다른 탭에서 새로 로그인해 쓸 수 있는 세션이 있으면 안내도 이동도 하지 않는다(이동 직전에도 다시 확인한다).
export const handleAuthFailure = (error) => {
  if (!(error instanceof AuthUnauthorizedError) || !isProtectedPath() || hasValidSession()) return

  toast.error('로그인 시간이 만료되었습니다. 다시 로그인해주세요.', {
    duration: 1800,
  })

  window.setTimeout(() => {
    if (hasValidSession()) return
    window.location.href = '/login'
  }, 250)
}

// ------------------------------
// Axios 인스턴스
// ------------------------------
export const maintenanceState = createMaintenanceState()

export const api = createApiClient({
  baseURL: import.meta.env.VITE_SERVER_DOMAIN,
  authRefresher,
  getAuthSessionId,
  hasAccessToken: () => getStoredAccessToken() !== null,
  onAuthFailure: handleAuthFailure,
  onMaintenance: maintenanceState.report,
  isOffline: () => navigator.onLine === false,
  isLocalPreview: isLocalPreviewMode,
})

export default api
