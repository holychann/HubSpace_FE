// 서버 점검 응답을 가려낸다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// 점검 스위치(백엔드 ops/server/maintenance.sh)를 켜면 Nginx 가 모든 API 요청에 503 과 이 코드를 돌려준다.
const MAINTENANCE_ERROR_CODE = 'MAINTENANCE'

export const MAINTENANCE_MESSAGE = '서비스 점검 중입니다. 잠시 후 다시 시도해주세요.'

export const isMaintenanceResponse = (response) =>
  response?.status === 503 && response.data?.error?.errorCode === MAINTENANCE_ERROR_CODE

// 요청이 점검 응답을 받았거나, 토큰 갱신이 점검으로 끝나 요청을 보내지 못한 오류(AuthUnavailableError)인지 본다.
export const isMaintenanceError = (error) =>
  error?.maintenance === true || isMaintenanceResponse(error?.response)

// 로그인이 필요한 화면이 점검 응답으로 내용을 불러오지 못했는지. ApiClient 가 켜고 AuthGate 가 읽어 화면 전체를 점검 안내로 바꾼다.
export const createMaintenanceState = () => {
  let active = false
  const listeners = new Set()
  const set = (next) => {
    if (active === next) return
    active = next
    listeners.forEach((listener) => listener())
  }
  return {
    get: () => active,
    report: () => set(true),
    clear: () => set(false),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
