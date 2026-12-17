import axios from 'axios'
import { LOCAL_PREVIEW_READ_ONLY_MESSAGE } from '../mocks/localPreview.js'
import { DEFAULT_TIMEOUT_MS, TIMEOUT_MESSAGE } from './requestTimeout.js'

// 중복 요청 방지와 401 복구를 붙인 axios 인스턴스를 만든다.
// 환경 변수·세션 저장소에 의존하지 않도록 주입받는다(createApiClient.test.js 참고). 연결은 ApiClient.js 에서 한다.

const getRequestKey = (config) => {
  const { method, url, params, data } = config
  return [method, url, JSON.stringify(params), JSON.stringify(data)].join('&')
}

/**
 * @param authRefresher     createAuthRefresher 가 돌려준 값
 * @param getAuthSessionId  지금 세션의 id. 요청을 보낼 때의 세션을 기억하는 데 쓴다
 * @param onAuthFailure     토큰을 얻지 못해 요청을 끝낼 때 부른다. 네트워크 오류·시간 초과·5xx 로 실패한 요청에는 부르지 않는다
 * @param isLocalPreview    로컬 미리보기면 로그인이 필요한 요청을 서버로 보내지 않는다
 */
export const createApiClient = ({
  baseURL,
  authRefresher,
  getAuthSessionId,
  onAuthFailure,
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

  // ------------------------------
  // 요청 인터셉터
  // ------------------------------
  api.interceptors.request.use(
    async (config) => {
      const requireAuth = config.requireAuth ?? false
      if (requireAuth && isLocalPreview) {
        return Promise.reject(new Error(LOCAL_PREVIEW_READ_ONLY_MESSAGE))
      }

      const key = getRequestKey(config)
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
          onAuthFailure(authError)
          return Promise.reject(authError)
        }
      }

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
          onAuthFailure(authError)
          return Promise.reject(authError)
        }

        // 요청 인터셉터가 세션을 다시 확인한 뒤 _retryToken 을 붙인다.
        return api(originalRequest)
      }

      return Promise.reject(err)
    },
  )

  return api
}
