import { apiPatchPrivate } from '../../../utils/ApiUtil'

// 입력 예시만 수정. 보낸 값으로 통째로 바꾸므로 고치지 않은 항목의 예시도 함께 보낸다. {} 면 모두 지운다.
// 서버는 거절도 HTTP 200 에 success: false 로 답한다. 대시보드는 예시를 쓰지 않아 목록 캐시는 그대로 둔다.
export const updateSearchPlaceholders = async ({ eventId, searchPlaceholders }) => {
  const res = await apiPatchPrivate(`/v1/events/${eventId}/search-placeholders`, {
    searchPlaceholders,
  })
  if (res?.success !== true) {
    throw new Error(res?.error?.errorMessage || '입력 예시 수정에 실패했습니다.')
  }
}
