// 시트로 만들기의 판단. 시트를 고르고 읽는 일은 SheetSourcePicker 가, 만드는 일은 SheetCreatePage 가 한다.
// 브라우저 전역에 기대지 않아 node --test 로 검증한다.
import { getFileCreateErrorMessage } from '../../csvCreatePage/utils/fileEventCreate.js'
import { toSearchPlaceholders } from '../../../utils/searchPlaceholders.js'
import { SHEET_PREVIEW_COPY, SHEET_READ_ERROR_COPY } from '../../../utils/sheetCopy.js'
import { findSheetError, getServerError, leaveMissingTab } from '../../../utils/sheetSource.js'

/** 만들지 못한 까닭. 시트의 오류가 아니면 엑셀 만들기와 같은 문구를 쓴다. */
export const getSheetCreateError = (error, tabName) => {
  const serverError = getServerError(error)
  const sheetError = findSheetError(serverError, tabName)
  if (sheetError?.kind === 'retry') {
    return { ...sheetError, message: SHEET_READ_ERROR_COPY.createRetry }
  }
  return (
    sheetError ?? {
      // 명단을 읽은 뒤에 시트를 고쳤으면 내용 오류로 거절한다. 다시 읽으면 풀린다.
      kind: serverError.code === 'EVENT-400' ? 'content' : 'other',
      message: getFileCreateErrorMessage(error),
    }
  )
}

// 'retry'와 'tooLarge'는 남기지 않는다. 칸에 '다시 읽기'가 나오는데, 누르면 고른 조회 항목이 지워진다.
const KEPT_CREATE_ERRORS = ['permission', 'reconnect', 'content', 'notFound', 'office']

/** 만들다가 난 오류 가운데 시트를 고르는 칸에서 풀 수 있는 것만 그 칸에 남긴다. 앞서 실패하며 남긴 문구는 지운다. */
export const setSheetCreateError = (source, error) => {
  if (error.kind === 'tabMissing') return { ...leaveMissingTab(source), error }
  return { ...source, error: KEPT_CREATE_ERRORS.includes(error.kind) ? error : null }
}

/**
 * 만들지 못한 까닭을 알릴 곳. 권한은 안내 창(modal)이 알린다.
 * 시트를 고르는 칸에 남긴 오류는 화면 위쪽에 있어 토스트(toast)로도 알리고, 나머지는 '페이지 생성' 버튼 위(banner)에 남긴다.
 */
export const getCreateFailurePlace = ({ kind }) => {
  if (kind === 'permission') return 'modal'
  return kind === 'tabMissing' || KEPT_CREATE_ERRORS.includes(kind) ? 'toast' : 'banner'
}

/** 아직 만들 수 없을 때 먼저 할 일. 명단을 읽었으면 null */
export const getUnreadyMessage = ({ spreadsheetId, dataset, error }) => {
  if (dataset) return null
  if (!spreadsheetId) return SHEET_PREVIEW_COPY.noSheet.title
  return error?.message ?? SHEET_PREVIEW_COPY.noTab.title
}

/** 명단이 없을 때 미리보기 자리에 적을 말. CsvPreview 의 빈 상태에 넣는다. */
export const getSheetPreviewState = ({ spreadsheetId, tabs, tab, status, error }) => {
  if (!spreadsheetId) return SHEET_PREVIEW_COPY.noSheet
  if (status !== 'idle') return SHEET_PREVIEW_COPY.loading
  if (error?.kind === 'noVisibleTabs') return SHEET_PREVIEW_COPY.noVisibleTabs
  // 탭 목록을 읽었거나 고른 탭이 없어졌으면 이어 할 일은 탭 고르기다.
  const isTabNeeded = !tab && (tabs.length > 0 || error?.kind === 'tabMissing')
  if (!error || isTabNeeded) return SHEET_PREVIEW_COPY.noTab
  // 시트를 고치면 풀리는 오류에만 고치라고 한다.
  if (['content', 'tooLarge'].includes(error.kind)) return SHEET_PREVIEW_COPY.failed
  return { title: SHEET_PREVIEW_COPY.failed.title, description: null }
}

export const toSheetCreateRequest = ({
  eventTitle,
  source,
  searchColumns,
  displayColumns,
  searchPlaceholders,
}) => ({
  eventTitle,
  spreadsheetId: source.spreadsheetId,
  sheetId: source.tab.sheetId,
  searchColumns,
  displayColumns: displayColumns.length ? displayColumns : null,
  searchPlaceholders: toSearchPlaceholders(searchColumns, searchPlaceholders),
})
