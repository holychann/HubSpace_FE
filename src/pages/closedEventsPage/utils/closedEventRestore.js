import { formatMonthDay, isBeforeActiveUntil, parseLocalDate } from '../../../utils/eventExpiration.js'

const CLOSED_BY_ADMIN_REASON = '관리자에 의해 종료됨'
const EXPIRED_REASON = '복구 기한 만료'

// 복구 기한이 지난 날짜. 종료 목록에는 오래된 페이지도 남으므로 올해가 아니면 연도를 붙인다.
function getExpiredReason(activeUntil, now) {
  const date = parseLocalDate(activeUntil)
  if (!date) return EXPIRED_REASON

  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}년 `
  return `${year}${formatMonthDay(activeUntil)} 만료`
}

// 복구할 수 없는 이유(더보기 메뉴에 보여줄 문구). 복구할 수 있으면 null.
// 서버 판정(restorable)이 있으면 기기 시계와 관계없이 따른다. 백엔드보다 먼저 배포돼 값이 없을 때만
// 자동 종료 예정 시각이 남았는지로 대신 판단한다.
export function getRestoreBlockedReason(event, now = new Date()) {
  if (event.closedByAdmin === true) return CLOSED_BY_ADMIN_REASON

  const isRestorable =
    typeof event.restorable === 'boolean' ? event.restorable : isBeforeActiveUntil(event.activeUntil, now)
  return isRestorable ? null : getExpiredReason(event.activeUntil, now)
}

// 복구 확인 모달의 요약 행. 복구해도 기간이 늘지 않으므로 원래 자동 종료일을 알려 준다.
export function getRestoreSummaryItems(activeUntil) {
  const items = [{ label: '조회 링크', value: '다시 열림' }]
  const endDate = formatMonthDay(activeUntil)
  if (endDate) items.push({ label: '자동 종료일', value: `${endDate} (변동 없음)` })
  return items
}

// 목록을 읽은 뒤 서버 상태가 달라져 복구가 거절됐을 때, 그 행에 반영할 값
const ROW_PATCHES = {
  'EVENT-409-EXPIRED': { restorable: false },
  'EVENT-403-ADMIN': { closedByAdmin: true, restorable: false },
}

// 복구 실패 응답에서 보여줄 문구와 목록에 반영할 내용을 꺼낸다. 도메인 오류는 HTTP 200 본문으로,
// 이용 정지 등은 4xx 본문으로 오므로 부르는 쪽이 어느 쪽이든 본문만 넘긴다. 응답이 없으면 body 는 undefined 다.
// 서버 내부 오류(500)는 error 로 감싸지 않고 errorMessage 가 최상위에 온다.
export function toRestoreFailure(body, requestErrorMessage) {
  const { errorCode, errorMessage } = body?.error ?? {}
  return {
    message:
      errorMessage || body?.errorMessage || body?.message || requestErrorMessage || '페이지 복구에 실패했습니다.',
    isMissing: errorCode === 'EVENT-404',
    rowPatch: ROW_PATCHES[errorCode] ?? null,
  }
}
