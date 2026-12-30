// 고른 구글 시트의 상태와 읽기 오류의 판단. SheetSourcePicker 와 그 부품을 쓰는 화면이 함께 쓴다.
// 브라우저 전역에 기대지 않아 node --test 로 검증한다.
import { SHEET_READ_ERROR_COPY, SHEET_SOURCE_COPY } from './sheetCopy.js'

/**
 * 고른 시트의 처음 상태. SheetSourcePicker 의 value 다.
 * spreadsheetId, spreadsheetName: 고른 시트
 * tabs: 보이는 탭의 { sheetId, title } 목록, tab: 그중 고른 탭
 * dataset: 고른 탭의 명단(toSheetDataset 의 결과)
 * status: 읽는 중인 것. 'idle' | 'tabs' | 'rows'
 * isPicking: 구글 파일 선택 창을 열었거나 여는 중
 * error: { kind, message } 또는 null
 */
export const EMPTY_SHEET_SOURCE = {
  spreadsheetId: null,
  spreadsheetName: '',
  tabs: [],
  tab: null,
  dataset: null,
  status: 'idle',
  isPicking: false,
  error: null,
}

// 서버의 오류 코드와 그때의 문구. kind 로 화면이 이어 할 일을 가른다.
const READ_ERRORS = {
  'GOOGLE-403': { kind: 'permission', message: SHEET_READ_ERROR_COPY.permission },
  'GOOGLE-400': { kind: 'reconnect', message: SHEET_READ_ERROR_COPY.reconnect },
  'GOOGLE-500': { kind: 'retry', message: SHEET_READ_ERROR_COPY.retry },
  'SHEET-400-FILE': { kind: 'office', message: SHEET_READ_ERROR_COPY.officeFile },
  'SHEET-400-LARGE': { kind: 'tooLarge', message: SHEET_READ_ERROR_COPY.tooLarge },
  'SHEET-404': { kind: 'notFound', message: SHEET_READ_ERROR_COPY.notFound },
}

// 오류 본문은 { success: false, error: { errorCode, errorMessage } } 이거나 { errorCode, errorMessage } 다.
// submitFileEvent 를 거친 오류에는 본문 대신 errorCode 가 있다.
// 문구는 본문의 것만 쓴다. 오류의 message 는 서버 문구가 없으면 axios 의 영어 문구다.
export const getServerError = (error) => {
  const body = error?.response?.data
  const detail = body?.error ?? body
  return { code: error?.errorCode ?? detail?.errorCode, message: detail?.errorMessage }
}

// 부를 때마다 새 객체를 준다. 화면은 권한 안내 창을 닫은 오류인지 새로 난 오류인지 객체로 가른다.
export const findSheetError = ({ code }, tabName) => {
  if (code === 'SHEET-404-TAB') {
    return { kind: 'tabMissing', message: SHEET_READ_ERROR_COPY.tabMissing(tabName) }
  }
  return READ_ERRORS[code] ? { ...READ_ERRORS[code] } : null
}

/**
 * 탭 목록이나 탭의 내용을 읽지 못한 까닭
 * @param {unknown} error 시트 API 의 오류
 * @param {string} [tabName] 고른 탭의 이름
 * @returns {{ kind: string, message: string }}
 */
export const toSheetReadError = (error, tabName) => {
  const serverError = getServerError(error)
  const sheetError = findSheetError(serverError, tabName)
  if (sheetError) return sheetError
  // 시트의 내용이 잘못됐다. 어디가 잘못됐는지는 서버의 문구에 있다.
  if (serverError.code === 'EVENT-400' && serverError.message) {
    return { kind: 'content', message: serverError.message }
  }
  // 이용이 정지된 회원이다. 다시 해도 풀리지 않으므로 까닭을 그대로 알린다. 다른 4xx 의 문구는 영어일 수 있어 쓰지 않는다.
  if (serverError.code === 'USER-403' && serverError.message) {
    return { kind: 'locked', message: serverError.message }
  }
  return { ...READ_ERRORS['GOOGLE-500'] }
}

// 다시 눌러도 풀리지 않아 까닭을 알려야 하는 오류
const PICK_BLOCKING_ERRORS = ['permission', 'reconnect', 'locked']

/** 구글 파일 선택 창을 열지 못한 까닭. 까닭을 알려야 하는 오류가 아니면 다시 눌러 보게 한다. */
export const toSheetPickError = (error) => {
  const readError = toSheetReadError(error)
  return PICK_BLOCKING_ERRORS.includes(readError.kind)
    ? readError
    : { kind: 'picker', message: SHEET_READ_ERROR_COPY.picker }
}

/** 고른 탭이 시트에서 없어졌으면 목록에서 빼고 남은 탭에서 다시 고르게 한다. */
export const leaveMissingTab = (source) => ({
  ...source,
  tabs: source.tabs.filter(({ sheetId }) => sheetId !== source.tab?.sheetId),
  tab: null,
  dataset: null,
})

/** 읽은 탭 목록을 쓸 수 없는 까닭. 서버는 보이는 탭만 주므로 비어 있으면 탭을 모두 숨긴 시트다. 쓸 수 있으면 null */
export const findTabsError = (tabs) =>
  tabs.length === 0
    ? { kind: 'noVisibleTabs', message: SHEET_READ_ERROR_COPY.noVisibleTabs }
    : null

export const getOnlyTab = (tabs) => (tabs.length === 1 ? tabs[0] : null)

const MAX_OPEN_TABS = 6
const FOLDED_TABS = 5

/** 모바일 목록에 보일 탭과 나머지를 펼치는 버튼의 글자. 접힐 탭을 골라 두었으면 접지 않는다. */
export const getVisibleTabs = (tabs, selectedTab = null) => {
  const visible = tabs.slice(0, FOLDED_TABS)
  const isSelectedHidden = tabs
    .slice(FOLDED_TABS)
    .some(({ sheetId }) => sheetId === selectedTab?.sheetId)
  if (tabs.length <= MAX_OPEN_TABS || isSelectedHidden) return { visible: tabs, moreLabel: null }
  return { visible, moreLabel: SHEET_SOURCE_COPY.moreTabs(tabs.length - FOLDED_TABS) }
}
