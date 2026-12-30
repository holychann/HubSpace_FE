// FORM 이벤트 생성 요청의 응답 판별과 오류 변환. 브라우저 전역에 기대지 않아 node --test 로 검증한다.
import {
  CREATE_TIMEOUT_MESSAGE,
  isOfflineError,
  isResultUnknownError,
  OFFLINE_MESSAGE,
} from '../../../apis/requestTimeout.js'

const toFormCreateError = (payload, fallbackError) => {
  const errorDetail = payload?.error ?? payload
  const error = new Error(
    errorDetail?.errorMessage || payload?.message || '조회 페이지 생성에 실패했습니다.',
  )
  error.errorCode = errorDetail?.errorCode
  error.cause = fallbackError
  return error
}

// send 는 서버 응답 본문을 돌려주는 전송 함수, invalidateCache 는 대시보드 목록 캐시를 비우는 함수다.
export const submitFormEvent = async ({ send, invalidateCache }) => {
  try {
    const response = await send()

    if (response?.success === false) {
      throw toFormCreateError(response)
    }

    invalidateCache()
    return response
  } catch (error) {
    // 서버에서는 만들어졌을 수 있다. 안내대로 대시보드에 가면 목록을 새로 읽게 한다.
    if (isResultUnknownError(error)) {
      invalidateCache()
      throw new Error(CREATE_TIMEOUT_MESSAGE, { cause: error })
    }
    if (isOfflineError(error)) throw new Error(OFFLINE_MESSAGE, { cause: error })

    const errorPayload = error?.response?.data

    if (errorPayload?.success === false || errorPayload?.errorCode || errorPayload?.error) {
      throw toFormCreateError(errorPayload, error)
    }

    throw error
  }
}
