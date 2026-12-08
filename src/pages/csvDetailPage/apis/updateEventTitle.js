import { apiPatchPrivate } from '../../../utils/ApiUtil'
import { updateCachedEventTitle } from '../../../utils/eventListCache'

// 이벤트 이름 수정. 성공 시 대시보드 목록 캐시도 함께 갱신한다.
export const updateEventTitle = async ({ eventId, eventTitle }) => {
  const res = await apiPatchPrivate(`/v1/events/${eventId}/title`, { eventTitle })
  const isSuccess = res?.isSuccess ?? res?.success ?? true

  if (!isSuccess) {
    throw new Error(
      res?.error?.errorMessage || res?.message || '이벤트 이름 수정에 실패했습니다.',
    )
  }

  updateCachedEventTitle(eventId, eventTitle)
  return res?.data ?? null
}
