import { apiGetPrivate } from '../../../utils/ApiUtil'
import { getAuthSessionId } from '../../../utils/authStorage'
import { createSessionSingleFlight } from '../../../utils/singleFlight'
import { toAdminEventDetail } from '../utils/adminEventDetail'

// 인증된 이벤트 상세 조회. FILE·FORM 상세정보 화면이 함께 쓴다.
export const fetchAdminEventDetail = async (eventId) =>
  toAdminEventDetail(await apiGetPrivate(`/v1/events/${eventId}`))

const singleFlight = createSessionSingleFlight(getAuthSessionId)

// 시트로 만든 페이지의 상세 조회. 대시보드에서 시작한 반영 시각 확인이 도는 중에 상세정보 화면을 열어도 막히지 않게 함께 기다린다.
// 저장이나 반영이 끝나면 expire() 를 부른다. 그 전에 보낸 조회에는 옛 값이 들어 있을 수 있어 더는 합류하지 않는다.
export const fetchSheetEventDetail = (eventId) =>
  singleFlight(eventId, () => fetchAdminEventDetail(eventId))
fetchSheetEventDetail.expire = singleFlight.expire
