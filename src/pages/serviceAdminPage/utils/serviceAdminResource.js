// useServiceAdminResource 의 상태 규칙. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
//
// request  지금 보내는 조회 { id, keepsDataOnError }. 다시 부를 때마다 id 가 바뀐다
// result   가장 최근에 끝난 조회 { query, requestId, data, error }
export const EMPTY_RESULT = { query: null, requestId: null, data: null, error: null }

export const succeedResult = ({ query, request, data }) => ({ query, requestId: request.id, data, error: null })

// 입력 중인 모달 뒤에서 부른 것(keepsDataOnError)이면 실패해도 보이던 내용을 지킨다.
export const failResult = (result, { query, request, error }) => {
  const keepsData = request.keepsDataOnError && result.query === query && result.data !== null
  return keepsData ? { ...result, requestId: request.id } : { query, requestId: request.id, data: null, error }
}

export const viewResult = (result, { query, request }) => {
  const isCurrent = result.query === query
  return {
    data: isCurrent ? result.data : null,
    lastData: result.data,
    error: isCurrent ? result.error : null,
    isRefreshing: isCurrent && result.data !== null && result.requestId !== request.id,
  }
}
