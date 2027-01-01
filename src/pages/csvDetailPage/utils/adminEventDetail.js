import { formatDate, isCount, toCountText } from '../../dashBoardPage/utils/formatStrings.js'
import { getExpiration } from '../../../utils/eventExpiration.js'
import { toFileNameLabel } from '../../../utils/fileNameLabel.js'
import { NO_SEARCH_PLACEHOLDERS } from '../../../utils/searchPlaceholders.js'
import { toSheetSyncCooldownUntil } from '../../../utils/sheetSync.js'

const LOAD_ERROR_MESSAGE = '페이지 정보를 불러오지 못했습니다.'

// 이벤트 상세 응답에서 상세정보 화면(FILE·FORM)이 쓰는 값만 꺼낸다. 이 API 는 실패해도 HTTP 200 에 success: false 로 응답할 수 있다.
// now 는 응답을 받은 때(ms)다.
export const toAdminEventDetail = (res, now = Date.now()) => {
  if (res?.success !== true || !res.data) {
    throw new Error(res?.error?.errorMessage || LOAD_ERROR_MESSAGE)
  }

  const {
    id,
    eventTitle,
    eventType,
    isActive,
    createdAt,
    count,
    viewCount,
    searchColumns,
    displayColumns,
    searchPlaceholders,
    fileName,
    formUrl,
    activeUntil,
    sheetSpreadsheetId,
    sheetTabId,
    sheetTabName,
    sheetSyncedAt,
    sheetSyncRetryAfterSeconds,
  } = res.data
  if (!Array.isArray(searchColumns)) throw new Error(LOAD_ERROR_MESSAGE)

  // 이벤트 ID 는 서버가 준 문자열 그대로 쓴다.
  return {
    id: String(id),
    eventTitle,
    eventType,
    isActive,
    // 생성 시각(시간대 없는 'YYYY-MM-DDTHH:mm:ss')
    createdAt: createdAt ?? null,
    count,
    viewCount: isCount(viewCount) ? viewCount : 0,
    searchColumns,
    displayColumns: Array.isArray(displayColumns) ? displayColumns : [],
    // 조회 항목 이름 → 신청자의 입력칸에 보여 줄 예시. 예시가 없는 항목은 들어 있지 않다
    searchPlaceholders: searchPlaceholders ?? NO_SEARCH_PLACEHOLDERS,
    // 서버에 저장된 현재 명단의 원본 파일명(FILE). 알 수 없으면 null
    fileName: toFileNameLabel(fileName),
    // 연결된 Google Form 주소(FORM)
    formUrl: formUrl ?? null,
    // 자동 종료 예정 시각(시간대 없는 'YYYY-MM-DDTHH:mm:ss'). 예전에 만든 페이지는 null
    activeUntil: activeUntil ?? null,
    // 연결된 구글 시트. sheetSpreadsheetId 가 null 이면 시트로 만든 페이지가 아니다
    sheetSpreadsheetId: sheetSpreadsheetId ?? null,
    sheetTabId: sheetTabId ?? null,
    sheetTabName: sheetTabName ?? null,
    // 마지막으로 시트 내용을 반영한 시각(시간대 없는 'YYYY-MM-DDTHH:mm:ss')
    sheetSyncedAt: sheetSyncedAt ?? null,
    // 마지막 반영에서 30초가 지나지 않아 다시 반영할 수 없으면 그 잠금이 끝나는 때(ms)
    sheetSyncCooldownUntil: toSheetSyncCooldownUntil(sheetSyncRetryAfterSeconds, now),
  }
}

// FILE 은 명단 행 수를 항상 보여주고, FORM 은 대시보드 카드처럼 인원이 빠진 응답이면 숨긴다.
const getCountText = ({ eventType, count }) => {
  if (eventType !== 'FORM') return `${toCountText(isCount(count) ? count : 0)}개 행`
  return isCount(count) ? `${toCountText(count)}건` : null
}

// '현재 설정' 카드의 날짜·숫자 행 문구. null 이면 그 행을 보여주지 않는다.
export const getSettingTexts = (event, now = new Date()) => ({
  createdDate: formatDate(event.createdAt) || null,
  count: getCountText(event),
  viewCount: `${toCountText(isCount(event.viewCount) ? event.viewCount : 0)}회`,
  // { date, isSoon }. 예정일이 없는 예전 페이지는 null
  expiration: getExpiration(event.activeUntil, now),
})
