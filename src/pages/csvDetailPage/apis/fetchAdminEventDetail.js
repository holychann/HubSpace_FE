import { apiGetPrivate } from '../../../utils/ApiUtil'
import { toAdminEventDetail } from '../utils/adminEventDetail'

// 인증된 이벤트 상세 조회. FILE·FORM 상세정보 화면이 함께 쓴다.
export const fetchAdminEventDetail = async (eventId) =>
  toAdminEventDetail(await apiGetPrivate(`/v1/events/${eventId}`))
