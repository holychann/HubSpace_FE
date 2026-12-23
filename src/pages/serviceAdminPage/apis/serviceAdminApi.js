import { ADMIN_WITHDRAW_TIMEOUT_MS, ADMIN_WITHDRAW_UNKNOWN_MESSAGE } from '../../../apis/requestTimeout'
import { apiGetPrivate, apiPostPrivate } from '../../../utils/ApiUtil'
import { getAuthSessionId } from '../../../utils/authStorage'
import { createSessionSingleFlight } from '../../../utils/singleFlight'
import { ACTION_FALLBACK_MESSAGES } from '../utils/memberActionResult'
import { withQuery } from '../utils/serviceAdminQuery'
import { loadListPage, requestServiceAdmin } from '../utils/serviceAdminRequest'

const request = (send, messages) => requestServiceAdmin(send, { ...messages, getSessionId: getAuthSessionId })

// 탭이나 검색어를 빠르게 되돌리면 앞서 보낸 같은 조회가 아직 진행 중일 수 있다. 그 결과를 함께 쓴다.
// 기다리는 동안 로그아웃하거나 다른 계정으로 로그인했으면 결과를 버리고 AuthSessionChangedError 로 끝난다.
const singleFlight = createSessionSingleFlight(getAuthSessionId)
const get = (url, fallbackMessage) =>
  singleFlight(url, () => request(() => apiGetPrivate(url), { fallbackMessage }))
const getList = (url, fallbackMessage) => loadListPage(() => get(url, fallbackMessage), fallbackMessage)

// 서버는 page 를 0부터 센다. 화면은 1부터 센 값을 넘긴다.
export const fetchMembers = ({ status, q, page }) =>
  getList(withQuery('/v1/admin/members', { status, q, page: page - 1 }), '회원 목록을 불러오지 못했어요.')

export const fetchMember = (id) => get(`/v1/admin/members/${id}`, '회원 정보를 불러오지 못했어요.')

export const fetchPages = ({ status, q, page }) =>
  getList(withQuery('/v1/admin/pages', { status, q, page: page - 1 }), '조회 페이지 목록을 불러오지 못했어요.')

export const fetchPage = (id) => get(`/v1/admin/pages/${id}`, '조회 페이지 정보를 불러오지 못했어요.')

export const fetchLogs = ({ action, page }) =>
  getList(withQuery('/v1/admin/logs', { action, page: page - 1 }), '작업 기록을 불러오지 못했어요.')

// 서버는 본문에 모르는 필드가 있으면 400 을 준다. 계약에 있는 필드만 보낸다.
export const lockMember = (id, { reason }) =>
  request(() => apiPostPrivate(`/v1/admin/members/${id}/lock`, { reason }), {
    fallbackMessage: ACTION_FALLBACK_MESSAGES.lock,
  })

export const unlockMember = (id, { reason }) =>
  request(() => apiPostPrivate(`/v1/admin/members/${id}/unlock`, { reason }), {
    fallbackMessage: ACTION_FALLBACK_MESSAGES.unlock,
  })

export const withdrawMember = (id, { reason, email }) =>
  request(
    () =>
      apiPostPrivate(
        `/v1/admin/members/${id}/withdraw`,
        { reason, email },
        { timeout: ADMIN_WITHDRAW_TIMEOUT_MS },
      ),
    {
      fallbackMessage: ACTION_FALLBACK_MESSAGES.withdraw,
      unknownMessage: ADMIN_WITHDRAW_UNKNOWN_MESSAGE,
    },
  )

export const closePage = (id, { reason }) =>
  request(() => apiPostPrivate(`/v1/admin/pages/${id}/close`, { reason }), {
    fallbackMessage: ACTION_FALLBACK_MESSAGES.close,
  })
