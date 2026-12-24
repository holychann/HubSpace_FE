// useServiceAdminResource 의 상태 규칙. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
//
// request  지금 보내는 조회 { id, keepsDataOnError }. 다시 부를 때마다 id 가 바뀐다
// result   가장 최근에 끝난 조회 { query, requestId, data, error, refreshError }
export const EMPTY_RESULT = { query: null, requestId: null, data: null, error: null, refreshError: null }

export const succeedResult = ({ query, request, data }) => ({
  query,
  requestId: request.id,
  data,
  error: null,
  refreshError: null,
})

// 입력 중인 모달 뒤에서 부르거나 새로고침한 것(keepsDataOnError)이면 실패해도 보이던 내용을 지키고 refreshError 로만 알린다.
export const failResult = (result, { query, request, error }) => {
  const keepsData = request.keepsDataOnError && result.query === query && result.data !== null
  return keepsData
    ? { ...result, requestId: request.id, refreshError: error }
    : { query, requestId: request.id, data: null, error, refreshError: null }
}

export const viewResult = (result, { query, request }) => {
  const isCurrent = result.query === query
  return {
    data: isCurrent ? result.data : null,
    lastData: result.data,
    error: isCurrent ? result.error : null,
    refreshError: isCurrent ? result.refreshError : null,
    isRefreshing: isCurrent && result.data !== null && result.requestId !== request.id,
  }
}
