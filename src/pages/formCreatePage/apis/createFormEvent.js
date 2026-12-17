import {
  CREATE_TIMEOUT_MESSAGE,
  FORM_CREATE_TIMEOUT_MS,
  isTimeoutError,
} from '../../../apis/requestTimeout'
import { apiPostPrivate } from '../../../utils/ApiUtil'
import { invalidateEventListCache } from '../../../utils/eventListCache'

export const GOOGLE_PERMISSION_REQUIRED_CODE = 'GOOGLE-403'

const toFormCreateError = (payload, fallbackError) => {
  const errorDetail = payload?.error ?? payload
  const error = new Error(
    errorDetail?.errorMessage || payload?.message || '조회 페이지 생성에 실패했습니다.',
  )
  error.errorCode = errorDetail?.errorCode
  error.cause = fallbackError
  return error
}

export const createFormEvent = async ({ eventTitle, searchColumns }) => {
  const payload = {
    eventTitle,
    searchColumns,
    eventType: 'FORM',
  }

  try {
    const response = await apiPostPrivate('/v1/events/form', payload, {
      timeout: FORM_CREATE_TIMEOUT_MS,
      timeoutErrorMessage: CREATE_TIMEOUT_MESSAGE,
    })

    if (response?.success === false) {
      throw toFormCreateError(response)
    }

    invalidateEventListCache()
    return response
  } catch (error) {
    const errorPayload = error?.response?.data

    if (errorPayload?.success === false || errorPayload?.errorCode || errorPayload?.error) {
      throw toFormCreateError(errorPayload, error)
    }

    // 시간이 초과돼도 서버에서는 만들어졌을 수 있다. 안내대로 대시보드에 가면 목록을 새로 읽게 한다.
    if (isTimeoutError(error)) invalidateEventListCache()
    throw error
  }
}
