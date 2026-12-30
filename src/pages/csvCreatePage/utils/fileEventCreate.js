// FILE 이벤트 생성 요청의 응답 판별과 오류 변환. 브라우저 전역에 기대지 않아 node --test 로 검증한다.
import {
  CREATE_TIMEOUT_MESSAGE,
  isOfflineError,
  isResultUnknownError,
  OFFLINE_MESSAGE,
} from '../../../apis/requestTimeout.js'

export const FILE_CREATE_FAILED_MESSAGE = '조회 페이지 생성에 실패했습니다.'

// null·배열이 아닌 객체만 돌려준다. 문자열 본문이나 error: "Bad Request" 같은 값은 버린다.
const asObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined

// 공백뿐이 아닌 첫 문자열을 고른다. 객체·숫자가 토스트나 Error 문구로 새지 않게 한다.
const firstText = (...values) =>
  values.find((value) => typeof value === 'string' && value.trim().length > 0)

// 서버 실패 본문 { success: false, error: { errorCode, errorMessage } } 또는 { errorCode, errorMessage } 를 Error 로 바꾼다.
// error 가 문자열인 본문({ error: 'INVALID_PARAMETER', errorMessage })은 최상위 값을 쓴다.
const toFileCreateError = (payload, cause) => {
  const body = asObject(payload)
  const errorDetail = asObject(body?.error)
  const error = new Error(
    firstText(errorDetail?.errorMessage, body?.errorMessage, body?.message) ??
      FILE_CREATE_FAILED_MESSAGE,
  )
  error.errorCode = firstText(errorDetail?.errorCode, body?.errorCode)
  if (cause) error.cause = cause
  return error
}

// 4xx/5xx 응답 본문이 서버가 만든 실패 본문인지 본다. 게이트웨이 HTML 같은 문자열 본문은 제외한다.
const isServerErrorPayload = (payload) =>
  asObject(payload) !== undefined &&
  (payload.success === false ||
    Boolean(payload.errorCode) ||
    Boolean(payload.error) ||
    Boolean(payload.errorMessage))

// send 는 서버 응답 본문을 돌려주는 전송 함수, invalidateCache 는 대시보드 목록 캐시를 비우는 함수다.
// 서버가 HTTP 200 으로 success: false 를 돌려줄 수 있으므로 success: true 일 때만 성공으로 본다.
export const submitFileEvent = async ({ send, invalidateCache }) => {
  let response
  try {
    response = await send()
  } catch (error) {
    // 서버에서는 만들어졌을 수 있다. 안내대로 대시보드에 가면 목록을 새로 읽게 한다.
    if (isResultUnknownError(error)) {
      invalidateCache()
      throw new Error(CREATE_TIMEOUT_MESSAGE, { cause: error })
    }
    if (isOfflineError(error)) throw new Error(OFFLINE_MESSAGE, { cause: error })

    const errorPayload = error?.response?.data
    if (isServerErrorPayload(errorPayload)) {
      throw toFileCreateError(errorPayload, error)
    }
    // 중복 요청 차단과 인증 만료는 호출한 쪽이 원래 오류로 판단하도록 그대로 넘긴다.
    throw error
  }

  if (response?.success !== true) {
    throw toFileCreateError(response)
  }

  invalidateCache()
  return response
}

// 생성 실패 토스트 문구. 정규화된 오류에는 response 가 없어 message 가 쓰이고,
// 정규화되지 않은 오류도 응답 본문의 서버 메시지를 먼저 보여준다. 항상 비어 있지 않은 문자열을 돌려준다.
export const getFileCreateErrorMessage = (err) => {
  const data = asObject(err?.response?.data)
  const errorDetail = asObject(data?.error)
  return (
    firstText(errorDetail?.errorMessage, data?.errorMessage, data?.message, err?.message) ??
    FILE_CREATE_FAILED_MESSAGE
  )
}
