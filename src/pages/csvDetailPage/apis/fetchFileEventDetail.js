import { apiGetPrivate } from '../../../utils/ApiUtil'
import { toFileNameLabel } from '../../../utils/fileNameLabel'

// 인증된 이벤트 상세 조회. 이 API 는 실패해도 HTTP 200 에 success: false 로 응답할 수 있다.
export const fetchFileEventDetail = async (eventId) => {
  const res = await apiGetPrivate(`/v1/events/${eventId}`)

  if (res?.success !== true || !res.data) {
    throw new Error(res?.error?.errorMessage || '페이지 정보를 불러오지 못했습니다.')
  }

  const { id, eventTitle, eventType, isActive, count, searchColumns, displayColumns, fileName, activeUntil } =
    res.data
  if (!Array.isArray(searchColumns)) {
    throw new Error('페이지 정보를 불러오지 못했습니다.')
  }

  // 이벤트 ID 는 서버가 준 문자열 그대로 쓴다.
  return {
    id: String(id),
    eventTitle,
    eventType,
    isActive,
    count,
    searchColumns,
    displayColumns: Array.isArray(displayColumns) ? displayColumns : [],
    // 서버에 저장된 현재 명단의 원본 파일명. 알 수 없으면 null
    fileName: toFileNameLabel(fileName),
    // 자동 종료 예정 시각(시간대 없는 'YYYY-MM-DDTHH:mm:ss'). 예전에 만든 페이지는 null
    activeUntil: activeUntil ?? null,
  }
}
