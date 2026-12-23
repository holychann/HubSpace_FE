// 서비스 관리 API 의 성공·실패를 한곳에서 판정한다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// 서버의 오류 모양이 여러 가지라(업무 오류는 HTTP 200 으로 온다) 화면이 직접 읽지 않게 한다.
import { TIMEOUT_MESSAGE } from '../../../apis/requestTimeout.js'
import {
  AuthSessionChangedError,
  AuthUnauthorizedError,
  AuthUnavailableError,
} from '../../../utils/authRefresh.js'
import { markNotAdmin } from '../../../utils/nicknameCache.js'
import { isUnexpectedlyEmpty } from './serviceAdminFormat.js'

const DUPLICATE_REQUEST_MESSAGE = '중복 요청 차단됨'

/**
 * kind    'server'(서버가 거절했거나 처리되지 않음) | 'unknown'(서버에서 끝났는지 모름) | 'duplicate'(같은 요청이 진행 중)
 * code    서버의 errorCode. 없으면 null
 * status  HTTP 상태 코드. 응답이 없으면 null
 */
export class ServiceAdminError extends Error {
  constructor(message, { kind, code = null, status = null, cause }) {
    super(message, { cause })
    this.name = 'ServiceAdminError'
    this.kind = kind
    this.code = code
    this.status = status
  }
}

const asObject = (value) => (value !== null && typeof value === 'object' ? value : null)
const asText = (value) => (typeof value === 'string' && value.trim() ? value : null)

// 오류 정보가 error 안에 있거나(감싼 모양) 최상위에 있다. error 가 문자열이면 문구를 믿지 않는다.
const getErrorDetail = (body) => {
  const wrapped = asObject(body)?.error
  return wrapped === undefined ? asObject(body) : asObject(wrapped)
}

// 토큰을 얻지 못했거나 세션이 바뀌어 보내지 않은 요청, 401 로 거절된 요청이다. 서버가 처리하지 않은 것이 확실하다.
const isAuthError = (error) =>
  error instanceof AuthUnauthorizedError ||
  error instanceof AuthUnavailableError ||
  error instanceof AuthSessionChangedError

const toServerError = ({ status, body, fallbackMessage, cause }) => {
  const detail = getErrorDetail(body)
  return new ServiceAdminError(asText(detail?.errorMessage) ?? fallbackMessage, {
    kind: 'server',
    code: asText(detail?.errorCode),
    status,
    cause,
  })
}

const toServiceAdminError = (error, { fallbackMessage, unknownMessage }) => {
  if (error?.message === DUPLICATE_REQUEST_MESSAGE) {
    return new ServiceAdminError(error.message, { kind: 'duplicate', cause: error })
  }
  if (isAuthError(error)) {
    return new ServiceAdminError(fallbackMessage, { kind: 'server', cause: error })
  }

  const response = error?.response
  // 응답이 없으면 제한 시간 초과나 네트워크 오류다. Nginx 가 끊어도(504) 서버는 하던 일을 계속하므로 같게 본다.
  if (!response || response.status === 504) {
    return new ServiceAdminError(unknownMessage, {
      kind: 'unknown',
      status: response?.status,
      cause: error,
    })
  }
  return toServerError({ status: response.status, body: response.data, fallbackMessage, cause: error })
}

const send = async (request, messages) => {
  let body
  try {
    body = await request()
  } catch (error) {
    throw toServiceAdminError(error, messages)
  }

  if (asObject(body)?.success === true) return body.data
  throw toServerError({ status: 200, body, fallbackMessage: messages.fallbackMessage })
}

/**
 * @param request         요청을 보내는 함수. 응답 본문을 돌려준다
 * @param fallbackMessage 서버 문구가 없을 때 보일 문구
 * @param unknownMessage  서버에서 끝났는지 모를 때 보일 문구
 * @param getSessionId    지금 로그인 세션의 id 를 돌려주는 함수
 * @returns 응답의 data. 실패하면 ServiceAdminError 를 던진다
 */
export const requestServiceAdmin = async (
  request,
  { fallbackMessage, unknownMessage = TIMEOUT_MESSAGE, getSessionId = () => null },
) => {
  const sessionId = getSessionId()
  try {
    return await send(request, { fallbackMessage, unknownMessage })
  } catch (error) {
    // 권한을 거둔 관리자다. 저장한 값을 내리면 ServiceAdminGate 가 대시보드로 보낸다.
    // 기다리는 동안 다른 계정으로 로그인했으면 이전 계정의 응답이므로 새 계정의 값을 건드리지 않는다.
    if (error.code === 'COMMON-403' && getSessionId() === sessionId) markNotAdmin()
    throw error
  }
}

// 서버가 개수를 센 뒤 목록을 읽는 사이에 항목이 지워지면 범위 안의 페이지가 비어 온다. 같은 페이지를 한 번만 다시 부르고,
// 그래도 비어 있으면 불러오지 못한 것으로 끝내 화면이 '다시 시도'를 보이게 한다.
export const loadListPage = async (load, fallbackMessage) => {
  const first = await load()
  if (!isUnexpectedlyEmpty(first)) return first

  const second = await load()
  if (!isUnexpectedlyEmpty(second)) return second
  throw new ServiceAdminError(fallbackMessage, { kind: 'server', status: 200 })
}
