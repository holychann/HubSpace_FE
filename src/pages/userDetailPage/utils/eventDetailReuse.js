// 조회 화면(/search)이 이미 받은 이벤트 정보(eventDetail)를 다시 쓰는 규칙.
// 결과 화면(/result)에서 '다시 조회하기'나 뒤로 가기로 돌아오면 /summary 를 다시 부르지 않고
// 로딩 화면 없이 바로 입력 화면을 보여 준다. React·API 코드를 가져오지 않아 node --test 로 검사한다.

const createPageLoadToken = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

// 이 페이지 로드에서만 쓰는 값. 브라우저는 새로고침해도 history state 를 그대로 두지만
// 이 모듈은 다시 읽혀 값이 바뀌므로, 새로고침 전에 저장한 정보는 쓰지 않고 /summary 를 다시 부른다.
export const PAGE_LOAD_TOKEN = createPageLoadToken()

const isStringArray = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string')

// 입력 화면(UserDetailContent)이 그릴 수 있는 정보인지 본다. 제목·표시 항목은 없어도 되지만, 있으면 글자여야 한다.
export const isValidEventDetail = (detail) =>
  detail !== null &&
  typeof detail === 'object' &&
  (detail.eventType === 'FORM' || detail.eventType === 'FILE') &&
  isStringArray(detail.searchColumns) &&
  (detail.eventTitle === null || detail.eventTitle === undefined || typeof detail.eventTitle === 'string') &&
  (detail.displayColumns === null || detail.displayColumns === undefined || isStringArray(detail.displayColumns))

// 서버는 eventId 를 64비트 숫자(TSID)로 보내므로 /summary 는 parseSummaryResponse 로 문자열로 읽는다.
// 문자열과 안전한 정수만 비교하고, 안전 범위를 넘는 숫자는 이미 끝자리가 바뀌었을 수 있어 같은 이벤트로 보지 않는다.
export const isSameEventId = (detailEventId, eventId) => {
  if (eventId === null || eventId === undefined || eventId === '') return false
  if (typeof detailEventId === 'string') return detailEventId === String(eventId)
  return Number.isSafeInteger(detailEventId) && String(detailEventId) === String(eventId)
}

// 결과 화면으로 넘기거나 조회 화면 기록에 남길 state.
// 어느 이벤트 주소에서 받은 정보인지(문자열이라 끝자리가 바뀌지 않는다)와 이 페이지 로드의 토큰을 함께 적는다.
export const createEventDetailState = (eventId, eventDetail, pageLoadToken = PAGE_LOAD_TOKEN) => ({
  eventDetail,
  eventDetailSource: { eventId: String(eventId), pageLoadToken },
})

// 결과 화면이 받은 정보를 조회 화면으로 돌려줄 때 쓴다.
// 토큰을 새로 적지 않으므로, 결과 화면을 새로고침한 뒤 돌아가면 /summary 를 다시 부른다.
export const pickEventDetailState = (state) => ({
  eventDetail: state?.eventDetail,
  eventDetailSource: state?.eventDetailSource,
})

// location.state 의 정보를 다시 쓸 수 있으면 그 정보를, 아니면 null 을 돌려준다.
export const getReusableEventDetail = (state, eventId, pageLoadToken = PAGE_LOAD_TOKEN) => {
  if (eventId === null || eventId === undefined || eventId === '') return null

  const source = state?.eventDetailSource
  if (source?.pageLoadToken !== pageLoadToken || source?.eventId !== String(eventId)) return null

  const detail = state.eventDetail
  if (!isValidEventDetail(detail) || !isSameEventId(detail.eventId, eventId)) return null
  return detail
}

// /summary 응답({ success: true, data })에서 이벤트 정보를 꺼낸다.
// success 가 true 가 아니거나(false·누락) data 가 없거나 형식이 맞지 않으면 오류를 던진다.
export const readEventDetailResponse = (response) => {
  if (response?.success !== true || !isValidEventDetail(response.data)) {
    throw new Error('이벤트 정보를 불러오지 못했습니다')
  }
  return response.data
}

// loaded 가 지금 방문(같은 eventId, 같은 location.key)에서 받은 결과인지 본다.
// 다른 곳에 갔다가 같은 이벤트로 새로 이동하면 key 가 달라 지난 실패를 다시 보여 주지 않고 새로 불러온다.
export const isLoadedForVisit = (loaded, eventId, locationKey = null) =>
  Boolean(eventId) && loaded?.eventId === eventId && (loaded.locationKey ?? null) === (locationKey ?? null)

// 조회 화면이 보여 줄 상태.
// 다시 쓸 정보가 있으면 그것을 먼저 쓰고, 없으면 지금 방문에서 받은 결과(loaded: { eventId, locationKey, eventDetail, error })를 쓴다.
export const getEventDetailViewState = ({ eventId, locationKey = null, loaded, reusableEventDetail }) => {
  if (!eventId) return { eventDetail: null, loading: false, error: '이벤트 ID가 없습니다' }
  if (reusableEventDetail) return { eventDetail: reusableEventDetail, loading: false, error: null }
  if (isLoadedForVisit(loaded, eventId, locationKey)) {
    return { eventDetail: loaded.eventDetail, loading: false, error: loaded.error }
  }
  return { eventDetail: null, loading: true, error: null }
}
