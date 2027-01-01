// 시트로 만든 페이지의 상세정보 화면의 판단. 이름을 고치는 규칙은 파일 상세정보(fileEventEdit.js)와 같다.
// 브라우저 전역에 기대지 않아 node --test 로 검증한다.
import {
  isOfflineError,
  isResultUnknownError,
  OFFLINE_MESSAGE,
} from '../../../apis/requestTimeout.js'
import { keepAvailableColumns } from '../../../utils/csvColumnSelection.js'
import { NO_SEARCH_PLACEHOLDERS, toSearchPlaceholders } from '../../../utils/searchPlaceholders.js'
import { SHEET_DETAIL_COPY, SHEET_SYNC_COPY } from '../../../utils/sheetCopy.js'
import { EMPTY_SHEET_SOURCE, leaveMissingTab } from '../../../utils/sheetSource.js'
import {
  getEditState,
  getServerMessage,
  getWorkOverlayCopy,
  hasPlaceholdersLeft,
  toSearchValue,
  toSubmitError,
} from '../../csvDetailPage/utils/fileEventEdit.js'

/** 다시 고르기를 열 때의 SheetSourcePicker 값. 지금 연결된 시트와 탭에서 시작하고 탭 목록은 이제 읽는다. */
export const openSheetSource = (event) => ({
  ...EMPTY_SHEET_SOURCE,
  spreadsheetId: event.sheetSpreadsheetId,
  spreadsheetName: event.fileName,
  tab: { sheetId: event.sheetTabId, title: event.sheetTabName },
  status: 'tabs',
})

/**
 * 다시 고르기를 연 뒤 연결된 시트의 탭 목록과 저장된 탭의 명단을 차례로 읽는다.
 * 그사이 다른 시트나 탭을 골랐거나 그만두었으면 늦게 온 답은 버린다.
 * @param {typeof readSheetTabs} readTabs sheetRequests.js 의 함수. 던지지 않고 까닭을 error 에 담는다
 * @param {typeof readSheetRows} readRows
 * @param {() => object | null} getPicked 지금 고르던 것
 * @param {(update: (prev) => object | null) => void} setPicked useState 의 set 함수처럼 앞 값을 받는 함수를 넘긴다
 */
export const readConnectedSheet = async ({ event, readTabs, readRows, getPicked, setPicked }) => {
  const { sheetSpreadsheetId, sheetTabId } = event
  const isWaiting = (picked, status) =>
    picked?.spreadsheetId === sheetSpreadsheetId &&
    picked.status === status &&
    picked.tab?.sheetId === sheetTabId
  const settle = (status, getNext) =>
    setPicked((prev) => (isWaiting(prev, status) ? getNext(prev) : prev))

  const { tabs, error } = await readTabs(sheetSpreadsheetId)
  if (!isWaiting(getPicked(), 'tabs')) return
  const tab = tabs.find(({ sheetId }) => sheetId === sheetTabId) ?? null
  settle('tabs', (prev) => ({ ...prev, tabs, tab, error, status: tab ? 'rows' : 'idle' }))
  if (!tab) return

  const { dataset, error: rowsError } = await readRows(sheetSpreadsheetId, tab)
  settle('rows', (prev) => ({
    ...(rowsError?.kind === 'tabMissing' ? leaveMissingTab(prev) : prev),
    status: 'idle',
    dataset,
    error: rowsError,
  }))
}

/**
 * 다시 고르기를 열 때의 고른 항목. dataset 은 이 항목들을 고른 명단이고, 저장된 항목은 아직 명단과 견주지 않았다.
 * placeholders 는 고친 예시만 담는다. 서버의 예시까지 옮겨 두면 그사이 다른 곳에서 고친 예시를 옛 값으로 되돌린다.
 * @param {{ placeholderDraft?: object }} edit getSheetEditState 의 결과. 저장하지 않은 예시를 이어서 고치게 넘긴다
 */
export const toColumnSelection = (
  { searchColumns, displayColumns },
  { placeholderDraft = NO_SEARCH_PLACEHOLDERS } = {},
) => ({
  dataset: null,
  searchValue: toSearchValue(searchColumns),
  displayValue: displayColumns,
  placeholders: placeholderDraft,
})

const toColumns = ({ searchValue, displayValue }) => ({
  searchColumns: searchValue.filter((value) => value !== '선택'),
  displayColumns: displayValue,
})

/** 읽은 명단이 바뀌었으면 1행에 같은 이름으로 있는 항목만 남긴다. 예시는 이름에 붙어 있어 그대로 두어도 된다. */
export const keepSelection = (selection, dataset) => {
  if (!dataset || selection.dataset === dataset) return selection
  const { searchColumns, displayColumns } = keepAvailableColumns(
    toColumns(selection),
    dataset.headers,
  )
  return {
    ...selection,
    dataset,
    searchValue: toSearchValue(searchColumns),
    displayValue: displayColumns,
  }
}

const isSheetChanged = (event, picked) => picked.spreadsheetId !== event.sheetSpreadsheetId
const isSourceChanged = (event, picked) =>
  isSheetChanged(event, picked) || (picked.tab !== null && picked.tab.sheetId !== event.sheetTabId)

const isSameList = (a, b) => a.length === b.length && a.every((value, index) => value === b[index])

/**
 * 고른 것이 지금 연결과 무엇이 다른지
 * @param {object} event 상세 조회의 페이지
 * @param {typeof EMPTY_SHEET_SOURCE | null} picked SheetSourcePicker 의 값. 다시 고르는 중이 아니면 null
 * @param {{ searchColumns: string[], displayColumns: string[], placeholders: object }} selection 고른 항목과 고친 입력 예시.
 *   예시만 달라진 것은 바뀐 것으로 보지 않는다. 명단을 다시 읽지 않고 예시만 따로 저장한다
 * @returns {{ isChanged: boolean, requiresConfirm: boolean, payload: object | null }}
 *   requiresConfirm 은 시트나 탭이 바뀌어 명단 전체가 교체되는지, payload 는 저장 요청의 본문이다. 명단을 읽기 전에는 null 이다
 */
export const getSheetEditPlan = ({ event, picked, selection }) => {
  const requiresConfirm = picked !== null && isSourceChanged(event, picked)
  const isRead = Boolean(picked?.dataset)
  const { searchColumns, displayColumns, placeholders } = selection
  const isChanged =
    requiresConfirm ||
    (isRead &&
      !(
        isSameList(searchColumns, event.searchColumns) &&
        isSameList(displayColumns, event.displayColumns)
      ))

  return {
    isChanged,
    requiresConfirm,
    payload:
      isChanged && isRead
        ? {
            spreadsheetId: picked.spreadsheetId,
            sheetId: picked.tab.sheetId,
            searchColumns,
            displayColumns: displayColumns.length ? displayColumns : null,
            // 비었어도 보내야 지운 예시가 남지 않는다.
            searchPlaceholders: toSearchPlaceholders(searchColumns, {
              ...event.searchPlaceholders,
              ...placeholders,
            }),
          }
        : null,
  }
}

/**
 * 이름과 시트, 입력 예시를 함께 본 저장 가능 여부와 버튼 옆 안내
 * @param {{ dataset, searchValue: string[], displayValue: string[], placeholders: object }} selection keepSelection 을 거친 고른 항목
 * @param {boolean} canSave 다시 고른 시트를 저장할 수 있는지. 반영 중이거나 결과를 모르는 동안에는 못 한다.
 *   반영이 끝난 뒤의 30초 잠금은 저장을 막지 않는다
 * @param {boolean} isSyncing 반영하는 중인지
 */
export const getSheetEditState = ({
  event,
  picked,
  selection,
  canSave,
  isSyncing,
  placeholderInputs,
  ...editAndProgress
}) => {
  const plan = getSheetEditPlan({
    event,
    picked,
    selection: { ...toColumns(selection), placeholders: selection.placeholders },
  })
  const edit = getEditState({
    ...editAndProgress,
    event,
    // 다시 고르는 동안에는 항목을 고르는 칸에서 예시를 고친다.
    placeholderInputs: picked ? selection.placeholders : placeholderInputs,
    dataset: plan.isChanged ? picked : null,
    searchValue: selection.searchValue,
    displayValue: selection.displayValue,
    isReading: picked !== null && (picked.isPicking || picked.status !== 'idle'),
  })
  const isBlocked = isSyncing || (plan.isChanged && (plan.payload === null || !canSave))

  let { submitHint } = edit
  if (edit.isTitleValid) {
    // 명단을 다시 읽지 않는 저장이다.
    const savesOnlyPageInfo =
      (edit.isTitleChanged || edit.isPlaceholdersChanged) && !plan.isChanged
    // 고를 항목이 없는 동안에는 항목이 모자란다고 알리지 않는다.
    if (!picked?.dataset) submitHint = null
    else if (!submitHint && !plan.requiresConfirm && !savesOnlyPageInfo) {
      submitHint = SHEET_DETAIL_COPY.saveGuide
    }
  }

  return { ...edit, ...plan, canSubmit: edit.canSubmit && !isBlocked, submitHint }
}

/** 지금 연결된 시트에서 저장된 탭을 고를 수 없는 까닭. 시트를 고르는 칸 안에 보인다. */
export const getSourceNotice = (event, picked) => {
  if (isSheetChanged(event, picked)) return null
  if (picked.error?.kind === 'notFound') return SHEET_DETAIL_COPY.notFound

  const { tabs, tab } = picked
  const isTabMissing =
    tab === null && tabs.length > 0 && !tabs.some(({ sheetId }) => sheetId === event.sheetTabId)
  if (!isTabMissing) return null
  const { title, description } = SHEET_DETAIL_COPY.tabMissing
  return { title: title(event.sheetTabName), description }
}

/** 지금 연결된 탭의 1행에 저장된 항목이 없을 때의 안내. 없는 항목은 keepSelection 이 고른 것에서 뺀다. */
export const getColumnNotice = (event, picked) => {
  if (!picked.dataset || isSourceChanged(event, picked)) return null

  const missing = [...event.searchColumns, ...event.displayColumns].filter(
    (column) => !picked.dataset.headers.includes(column),
  )
  if (missing.length === 0) return null
  const { title, description } = SHEET_DETAIL_COPY.columnMissing
  return { title: title(missing.join('’, ‘')), description }
}

// 다시 고른 시트나 탭의 1행에 없어 표시 항목에서 빠지는 항목. 시트와 탭이 그대로면 getColumnNotice 가 알린다.
const getDroppedDisplayColumns = (event, picked) =>
  picked.dataset && isSourceChanged(event, picked)
    ? event.displayColumns.filter((column) => !picked.dataset.headers.includes(column))
    : []

/** 빠진 표시 항목의 안내. '조회 결과에 표시할 정보' 칸 아래에 둔다. 빠진 것이 없으면 null */
export const getDroppedDisplayNotice = (event, picked) => {
  const dropped = getDroppedDisplayColumns(event, picked)
  if (dropped.length === 0) return null
  const { tab, sheet } = SHEET_DETAIL_COPY.displayDropped
  return (isSheetChanged(event, picked) ? sheet : tab)(dropped.join('’, ‘'))
}

// 문구에서 ‘’ 안에 든 이름을 앞에서부터 찾아 나눈다. 이름은 굵게 보인다.
const splitNames = (message, names) => {
  const parts = []
  let rest = message
  for (const name of names) {
    const start = rest.indexOf(`‘${name}’`) + 1
    parts.push({ text: rest.slice(0, start) }, { text: name, isName: true })
    rest = rest.slice(start + name.length)
  }
  return [...parts, { text: rest }]
}

// 확인 창의 요약 상자. 빠지는 항목이 없으면 상자를 두지 않는다.
const getConfirmSummary = (event, picked) => {
  const dropped = getDroppedDisplayColumns(event, picked)
  if (dropped.length === 0) return undefined
  return [{ label: SHEET_DETAIL_COPY.displayDropped.summaryLabel, value: dropped.join(', ') }]
}

/** 시트나 탭을 바꿔 저장하기 전의 확인 창 문구. message 는 이어 붙일 조각, summaryItems 는 ConfirmModal 의 요약 상자다. */
export const getConfirmCopy = ({ event, picked, isTitleChanged }) => {
  const isOtherSheet = isSheetChanged(event, picked)
  const copy = isOtherSheet ? SHEET_DETAIL_COPY.replaceConfirm : SHEET_DETAIL_COPY.replaceTabConfirm
  const names = [...(isOtherSheet ? [picked.spreadsheetName] : []), picked.tab.title]
  const message = splitNames(copy.message(...names), names)
  const summaryItems = getConfirmSummary(event, picked)
  if (!isTitleChanged) return { ...copy, message, summaryItems }

  const { title, lead, confirm } = SHEET_DETAIL_COPY.replaceWithTitleConfirm
  return {
    title,
    message: [{ text: `${lead} ` }, ...message],
    summaryItems,
    cancel: copy.cancel,
    confirm,
  }
}

/** 저장하는 동안 화면을 막고 보일 문구 */
export const getSheetWorkCopy = ({ isSheetSaved, isTitleChanged, eventTitle, ...edits }) =>
  isSheetSaved && !isTitleChanged
    ? { message: SHEET_SYNC_COPY.syncing.title, detail: eventTitle }
    : getWorkOverlayCopy({ isFileChanged: isSheetSaved, isTitleChanged, eventTitle, ...edits })

/**
 * 저장에 성공한 뒤의 페이지. payload 는 보낸 본문, sheet 는 반영 결과(sheetSyncStore 의 sheet)다.
 * 페이지를 읽을 때의 잠금(sheetSyncCooldownUntil)은 앞선 반영의 것이라 비운다. 새 잠금은 sheetSyncStore 가 쥔다.
 */
export const applySavedSheet = (event, payload, sheet) => ({
  ...event,
  ...sheet,
  sheetSyncCooldownUntil: null,
  sheetSpreadsheetId: payload.spreadsheetId,
  sheetTabId: payload.sheetId,
  searchColumns: payload.searchColumns,
  displayColumns: payload.displayColumns ?? [],
  searchPlaceholders: payload.searchPlaceholders,
})

/**
 * 반영 결과(sheetSyncStore 의 sheet)를 옮긴 페이지. 반영 시각을 확인해 안 결과에는 시트와 탭의 ID 도 있지만 옮기지 않는다.
 * 조회 항목과 함께 다시 읽어 옮겨야 새 탭을 옛 항목과 견주지 않는다. 앞선 반영의 잠금은 applySavedSheet 처럼 비운다.
 */
export const applySyncedSheet = (event, { count, fileName, sheetTabName, sheetSyncedAt }) => ({
  ...event,
  count,
  fileName,
  sheetTabName,
  sheetSyncedAt,
  sheetSyncCooldownUntil: null,
})

/**
 * 답을 받지 못한 저장이 서버에는 고른 대로 되어 있는지. nextEvent 는 다시 읽은 페이지다.
 * 답을 기다리는 사이에 고친 예시가 남아 있으면 아직 저장할 것이 있다.
 */
export const isSelectionSaved = ({ nextEvent, picked, selection }) =>
  !getSheetEditPlan({ event: nextEvent, picked, selection }).isChanged &&
  !hasPlaceholdersLeft(nextEvent, selection.placeholders)

/** Google 권한 화면에 다녀온 뒤 되살릴, 고치던 예시. 저장소 값은 누구나 고칠 수 있어 글자만 받는다. */
export const toSavedPlaceholders = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([, text]) => typeof text === 'string'))
    : NO_SEARCH_PLACEHOLDERS

/** 저장하지 못한 까닭. isSheetSaved 는 이름보다 먼저 보낸 시트가 저장됐는지다. */
export const toSheetSubmitError = (err, { isSheetSaved }) => {
  if (!isSheetSaved) return toSubmitError(err)
  if (isResultUnknownError(err)) {
    return { needsRefresh: true, message: SHEET_DETAIL_COPY.titleUnknown }
  }
  const reason = isOfflineError(err) ? OFFLINE_MESSAGE : getServerMessage(err)
  return { needsRefresh: false, message: SHEET_DETAIL_COPY.titleFailed(reason) }
}

/**
 * 다시 고르기를 그만두거나 화면을 떠날 때 안내를 닫을지. 고르다 만 시트를 저장하지 못한 것은 지금 연결된 시트의 일이 아니라
 * 여기와 대시보드에 남기지 않는다. 결과를 모르거나 반영하는 동안의 안내는 스토어가 닫지 않는다.
 * @param {boolean} isRelinking 다시 고르는 중인지. 저장에 성공하면 끝나므로, 그 뒤의 안내는 지금 연결된 시트의 일이다
 * @param {boolean} isSaveResult 지금 안내가 이번에 다시 고른 것을 저장한 결과인지
 * @param {boolean} isConflict 다른 반영이 먼저 끝났는지. 지금 연결된 시트의 일이라 남긴다
 */
export const shouldDismissSaveResult = ({ isRelinking, isSaveResult, isConflict }) =>
  isRelinking && isSaveResult && !isConflict

/** 다시 읽는 사이에 반영이 끝났으면 그 전의 내용이 담긴 답은 버린다. */
export const keepNewerEvent = (event, nextEvent) =>
  nextEvent.sheetSyncedAt < event.sheetSyncedAt ? event : nextEvent
