// 조회 화면(/search)이 이미 받은 이벤트 정보(eventDetail)를 다시 쓰는 규칙.
// 결과 화면(/result)에서 '다시 조회하기'나 뒤로 가기로 돌아오면 /summary 를 다시 부르지 않고
// 로딩 화면 없이 바로 입력 화면을 보여 준다. React·API 코드를 가져오지 않아 node --test 로 검사한다.

import { isMaintenanceError } from '../../../apis/maintenance.js'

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

export const EVENT_ERROR_CODES = {
  CLOSED: 'EVENT-410',
  NOT_FOUND: 'EVENT-404',
  INVALID_PARAMETER: 'INVALID_PARAMETER',
}

const createSummaryError = (message, eventStatus) => {
  const err = new Error(message)
  err.eventStatus = eventStatus
  return err
}

// /summary 실패 원인을 전용 화면 상태('closed' | 'notFound' | 'maintenance' | 'error')로 분류한다.
export const classifySummaryError = (err) => {
  if (err?.eventStatus === 'closed' || err?.eventStatus === 'notFound' || err?.eventStatus === 'error') {
    return err.eventStatus
  }
  if (isMaintenanceError(err)) return 'maintenance'
  const status = err?.response?.status
  const errorCode = err?.response?.data?.error?.errorCode ?? err?.response?.data?.errorCode
  const legacyError = err?.response?.data?.error

  if (errorCode === EVENT_ERROR_CODES.CLOSED || status === 410) return 'closed'
  if (
    errorCode === EVENT_ERROR_CODES.NOT_FOUND ||
    status === 404 ||
    (status === 400 && legacyError === EVENT_ERROR_CODES.INVALID_PARAMETER)
  ) {
    return 'notFound'
  }
  return 'error'
}

// /summary 응답({ success: true, data })에서 이벤트 정보를 꺼낸다.
// 종료(EVENT-410)·없음(EVENT-404)은 상태 코드를 보존해 전용 안내 화면으로 분기하고,
// 그 밖의 실패·깨진 형식은 일시 오류('error')로 던진다.
export const readEventDetailResponse = (response) => {
  if (response?.success === false) {
    const errorCode = response?.error?.errorCode
    const serverMessage =
      typeof response?.error?.errorMessage === 'string' && response.error.errorMessage.trim()
        ? response.error.errorMessage.trim()
        : null

    if (errorCode === EVENT_ERROR_CODES.CLOSED) {
      throw createSummaryError(serverMessage || '종료된 조회 페이지입니다.', 'closed')
    }
    if (errorCode === EVENT_ERROR_CODES.NOT_FOUND) {
      throw createSummaryError(serverMessage || '조회 페이지가 존재하지 않습니다.', 'notFound')
    }
  }

  if (response?.success !== true || !isValidEventDetail(response.data)) {
    throw createSummaryError('조회 페이지를 불러오지 못했습니다', 'error')
  }
  return response.data
}

// loaded 가 지금 방문(같은 eventId, 같은 location.key)에서 받은 결과인지 본다.
// 다른 곳에 갔다가 같은 이벤트로 새로 이동하면 key 가 달라 지난 실패를 다시 보여 주지 않고 새로 불러온다.
export const isLoadedForVisit = (loaded, eventId, locationKey = null) =>
  Boolean(eventId) && loaded?.eventId === eventId && (loaded.locationKey ?? null) === (locationKey ?? null)

// 조회 화면이 보여 줄 상태.
// 다시 쓸 정보가 있으면 그것을 먼저 쓰고, 없으면 지금 방문에서 받은 결과(loaded: { eventId, locationKey, eventDetail, error, errorStatus })를 쓴다.
export const getEventDetailViewState = ({ eventId, locationKey = null, loaded, reusableEventDetail }) => {
  if (!eventId) {
    return { eventDetail: null, loading: false, error: '조회 페이지 ID가 없습니다', errorStatus: 'notFound' }
  }
  if (reusableEventDetail) {
    return { eventDetail: reusableEventDetail, loading: false, error: null, errorStatus: null }
  }
  if (isLoadedForVisit(loaded, eventId, locationKey)) {
    return {
      eventDetail: loaded.eventDetail,
      loading: false,
      error: loaded.error,
      errorStatus: loaded.errorStatus ?? (loaded.error ? 'error' : null),
    }
  }
  return { eventDetail: null, loading: true, error: null, errorStatus: null }
}
