import axios from 'axios'
import { LOCAL_PREVIEW_READ_ONLY_MESSAGE } from '../mocks/localPreview.js'
import { isMaintenanceError } from './maintenance.js'
import {
  DEFAULT_TIMEOUT_MS,
  isOfflineError,
  isTimeoutError,
  NO_RESPONSE_MESSAGE,
  OFFLINE_MESSAGE,
  TIMEOUT_MESSAGE,
} from './requestTimeout.js'

// 중복 요청 방지와 401 복구를 붙인 axios 인스턴스를 만든다.
// 환경 변수·세션 저장소에 의존하지 않도록 주입받는다(createApiClient.test.js 참고). 연결은 ApiClient.js 에서 한다.

// 로그인이 필요한 요청은 세션이 다르면 다른 요청이다. 다른 계정으로 바뀐 뒤의 요청이 이전 계정의 응답을 기다리느라 막히지 않게 한다.
const getRequestKey = (config, sessionScope) => {
  const { method, url, params, data } = config
  return [sessionScope, method, url, JSON.stringify(params), JSON.stringify(data)].join('&')
}

// 상태 코드와 함께 온 실패 본문({ success: false, error: { errorMessage } })의 문구를 꺼낸다. 문자열이 아니면 쓰지 않는다.
const getServerErrorMessage = (body) => {
  const message = body?.success === false ? body.error?.errorMessage : null
  return typeof message === 'string' && message.trim() ? message : null
}

// 응답 없이 끝난 요청의 문구. 시간 초과의 문구는 timeoutErrorMessage 가 정하고,
// 보내지 않은 요청(중복 요청 차단, 인증 실패, 로컬 미리보기)은 axios 오류가 아니라 제 문구를 그대로 쓴다.
const getNoResponseMessage = (error) => {
  if (error.isAxiosError !== true || error.response || isTimeoutError(error)) return null
  return isOfflineError(error) ? OFFLINE_MESSAGE : NO_RESPONSE_MESSAGE
}

/**
 * @param authRefresher     createAuthRefresher 가 돌려준 값
 * @param getAuthSessionId  지금 세션의 id. 요청을 보낼 때의 세션을 기억하는 데 쓴다
 * @param hasAccessToken    저장된 access 토큰이 있는지(만료됐어도 있는 것으로 본다)
 * @param onAuthFailure     토큰을 얻지 못해 요청을 끝낼 때 부른다. 네트워크 오류·시간 초과·5xx 로 실패한 요청에는 부르지 않는다
 * @param onMaintenance     로그인이 필요한 화면의 조회(GET)가 서버 점검으로 실패했을 때 부른다. 저장·생성 요청에는 부르지 않는다(입력하던 화면을 지키려고)
 * @param isOffline         지금 브라우저가 오프라인인지. 오프라인이어도 요청은 그대로 보낸다
 * @param now               지금 시각(ms). 요청이 실패하기까지 걸린 시간을 재는 데 쓴다
 * @param isLocalPreview    로컬 미리보기면 로그인이 필요한 요청을 서버로 보내지 않는다
 */
export const createApiClient = ({
  baseURL,
  authRefresher,
  getAuthSessionId,
  hasAccessToken = () => true,
  onAuthFailure,
  onMaintenance,
  isOffline = () => false,
  now = Date.now,
  isLocalPreview = false,
}) => {
  const api = axios.create({
    baseURL,
    headers: { 'Content-Type': 'application/json' },
    withCredentials: true,
    // 오래 걸리는 요청은 부르는 쪽이 requestTimeout.js 의 값으로 덮어쓴다.
    timeout: DEFAULT_TIMEOUT_MS,
    timeoutErrorMessage: TIMEOUT_MESSAGE,
  })

  const pendingRequests = new Map()

  const reportMaintenance = (config, error) => {
    if (config?.requireAuth && config.method === 'get' && isMaintenanceError(error)) onMaintenance?.()
  }

  // 같은 요청인지 가릴 때 쓰는 세션. 401 뒤 다시 보내는 요청은 그사이 세션이 바뀌었어도 처음 보낸 세션의 요청이다.
  // 토큰이 없으면 나누지 않는다. 로그아웃한 상태에서는 갱신이 401 로 끝날 때마다 세션 id 가 바뀌어,
  // 세션이 비워질 때 다시 조회하는 화면(대시보드)의 요청이 막히지 않고 갱신을 되풀이한다.
  const getSessionScope = (config) => {
    if (!config.requireAuth) return ''
    if (config._retry) return config._authEpoch ?? ''
    return hasAccessToken() ? (getAuthSessionId() ?? '') : ''
  }

  // ------------------------------
  // 요청 인터셉터
  // ------------------------------
  api.interceptors.request.use(
    async (config) => {
      const requireAuth = config.requireAuth ?? false
      if (requireAuth && isLocalPreview) {
        return Promise.reject(new Error(LOCAL_PREVIEW_READ_ONLY_MESSAGE))
      }

      const key = getRequestKey(config, getSessionScope(config))
      if (pendingRequests.has(key)) return Promise.reject(new Error('중복 요청 차단됨'))
      pendingRequests.set(key, true)
      // 전송 중 config.data 가 문자열로 바뀌어 키를 다시 계산하면 달라지므로 처음 키를 보관한다.
      config._requestKey = key

      if (requireAuth) {
        try {
          if (config._retry) {
            // 401 뒤 다시 보낼 때는 저장소를 다시 읽지 않고 recoverFromUnauthorized 가 확인한 토큰을 붙인다.
            // 그 사이 다른 탭에서 세션이 바뀌었으면 보내지 않는다(이전 계정의 요청이 새 계정 토큰으로 가지 않게).
            const retryToken = authRefresher.confirmRetryToken(
              { token: config._authToken, epoch: config._authEpoch },
              config._retryToken,
            )
            config.headers.Authorization = `Bearer ${retryToken}`
          } else {
            const accessToken = await authRefresher.getUsableAccessToken()
            config._authToken = accessToken
            config._authEpoch = getAuthSessionId()
            config.headers.Authorization = `Bearer ${accessToken}`
          }
        } catch (authError) {
          // 요청을 보내지 않으므로 여기서 중복 요청 기록을 지운다.
          pendingRequests.delete(key)
          reportMaintenance(config, authError)
          onAuthFailure(authError)
          return Promise.reject(authError)
        }
      }

      // 보낼 때 이미 오프라인이었는지와 보낸 시각을 적어 둔다(requestTimeout.js 의 isOfflineError 가 쓴다).
      config._sentOffline = isOffline()
      config._sentAt = now()
      return config
    },
    (err) => Promise.reject(err),
  )

  api.interceptors.response.use(
    (res) => {
      pendingRequests.delete(res.config._requestKey)
      return res.data
    },
    async (err) => {
      // 시간 초과·네트워크 오류로 끝난 요청도 여기서 기록을 지워 바로 다시 시도할 수 있다.
      const originalRequest = err.config
      if (originalRequest) {
        pendingRequests.delete(originalRequest._requestKey)
        originalRequest._failedAfterMs = now() - originalRequest._sentAt
      }

      // 보호된 요청의 401 에만 갱신을 연결하고, 원래 요청은 한 번만 다시 보낸다.
      if (err.response?.status === 401 && originalRequest?.requireAuth && !originalRequest._retry) {
        originalRequest._retry = true

        try {
          originalRequest._retryToken = await authRefresher.recoverFromUnauthorized({
            token: originalRequest._authToken,
            epoch: originalRequest._authEpoch,
          })
        } catch (authError) {
          reportMaintenance(originalRequest, authError)
          onAuthFailure(authError)
          return Promise.reject(authError)
        }

        // 요청 인터셉터가 세션을 다시 확인한 뒤 _retryToken 을 붙인다.
        return api(originalRequest)
      }

      reportMaintenance(originalRequest, err)

      // 화면들은 err.message 를 그대로 보여 주므로 서버 문구로 바꿔 넘긴다. 이용이 정지된 회원의 403 이 어느 화면에서든
      // 'Request failed with status code 403' 대신 정지 안내로 보인다. 403 에는 갱신하거나 세션을 지우지 않는다.
      // 응답 없이 끝났으면 'Network Error' 대신 안내 문구를 넘긴다.
      const message = getServerErrorMessage(err.response?.data) ?? getNoResponseMessage(err)
      if (message) err.message = message

      return Promise.reject(err)
    },
  )

  return api
}
