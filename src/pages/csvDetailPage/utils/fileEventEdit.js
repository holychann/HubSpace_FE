import {
  isOfflineError,
  isResultUnknownError,
  isTimeoutError,
  OFFLINE_MESSAGE,
} from '../../../apis/requestTimeout.js'
import { keepAvailableColumns, MAX_DISPLAY_COLUMNS } from '../../../utils/csvColumnSelection.js'
import { isSameSearchPlaceholders, NO_SEARCH_PLACEHOLDERS } from '../../../utils/searchPlaceholders.js'

export const EMPTY_SEARCH_VALUE = ['선택', '선택', '선택']

export const toSearchValue = (columns) => [...columns, ...EMPTY_SEARCH_VALUE].slice(0, 3)

/**
 * 새 파일을 읽은 뒤의 고른 항목. 처음이면 저장된 항목, 이미 고르던 중이면 그것에서 새 파일에 있는 것만 남긴다.
 * placeholders 는 고친 예시만 담는다. 서버의 예시까지 옮겨 두면 그사이 다른 곳에서 고친 예시를 옛 값으로 되돌린다.
 * 위 카드에서 고치던 예시(placeholderInputs)도 확인한 것으로 보고 이어받는다.
 */
export const toFileSelection = ({
  event,
  current,
  headers,
  placeholderDraft,
  placeholderInputs,
}) => {
  const base = current
    ? {
        searchColumns: current.searchValue.filter((value) => value !== '선택'),
        displayColumns: current.displayValue,
      }
    : { searchColumns: event.searchColumns, displayColumns: event.displayColumns }
  const next = keepAvailableColumns(base, headers)
  return {
    searchValue: toSearchValue(next.searchColumns),
    displayValue: next.displayColumns,
    placeholders: { ...(current?.placeholders ?? placeholderDraft), ...placeholderInputs },
  }
}

export const getBlockedReason = (event) => {
  if (event.eventType !== 'FILE') return '파일로 만든 페이지만 수정할 수 있습니다.'
  if (event.isActive !== true) return '종료된 페이지는 수정할 수 없습니다.'
  return null
}

// 고친 예시(바꾼 항목만 담은 객체)를 서버의 예시에 덮어 쓰면 달라지는지
export const hasPlaceholdersLeft = (event, edits) =>
  !isSameSearchPlaceholders(
    event.searchColumns,
    { ...event.searchPlaceholders, ...edits },
    event.searchPlaceholders,
  )

// 현재 이름·파일·입력 예시 변경 상태와 저장 가능 여부, 하단 안내 문구를 한곳에서 계산한다.
// editedPlaceholders 는 확인한 예시, placeholderInputs 는 고치는 중인 예시다. 명단을 다시 고르는 동안에는 그 칸에서 고친 예시다.
// 화면에 보이고 저장할 예시는 언제나 서버의 지금 예시에 이 둘을 덮어 쓴 effectivePlaceholders 다.
export const getEditState = ({
  event,
  editedTitle = null,
  isEditingTitle = false,
  titleInput = '',
  dataset = null,
  searchValue = EMPTY_SEARCH_VALUE,
  displayValue = [],
  editedPlaceholders = NO_SEARCH_PLACEHOLDERS,
  placeholderInputs = NO_SEARCH_PLACEHOLDERS,
  isReading = false,
  isSubmitting = false,
  isRefreshing = false,
}) => {
  const effectiveTitle = isEditingTitle
    ? titleInput.trim()
    : (editedTitle ?? event?.eventTitle ?? '').trim()
  const isTitleValid = effectiveTitle.length > 0
  const isTitleChanged = Boolean(event) && isTitleValid && effectiveTitle !== event.eventTitle
  // 입력칸에서 확인한 이름. 다시 편집하면서 입력칸을 비워도 사라지지 않으므로 이탈은 계속 막는다.
  const hasConfirmedTitleDraft =
    Boolean(event) && editedTitle !== null && editedTitle !== event.eventTitle
  const isFileChanged = dataset !== null

  const placeholderDraft = { ...editedPlaceholders, ...placeholderInputs }
  // 명단을 바꾸면 예시도 그 요청에 함께 가므로 따로 저장하지 않는다.
  const isPlaceholdersChanged =
    Boolean(event) && !isFileChanged && hasPlaceholdersLeft(event, placeholderDraft)
  const hasConfirmedPlaceholderDraft =
    Boolean(event) && hasPlaceholdersLeft(event, editedPlaceholders)

  const validSearch = searchValue.filter((value) => value !== '선택')
  const isSearchValid =
    validSearch.length >= 2 &&
    validSearch.length <= 3 &&
    new Set(validSearch).size === validSearch.length
  // 상한이 생기기 전에 4개 이상 고른 페이지는 기존 설정이 그대로 채워지므로 저장 전에 줄이게 한다.
  const isDisplayValid = displayValue.length <= MAX_DISPLAY_COLUMNS

  const hasChanges =
    isTitleChanged ||
    hasConfirmedTitleDraft ||
    isFileChanged ||
    isPlaceholdersChanged ||
    hasConfirmedPlaceholderDraft
  const canSubmit =
    Boolean(event) &&
    isTitleValid &&
    (isTitleChanged || isFileChanged || isPlaceholdersChanged) &&
    (!isFileChanged || (isSearchValid && isDisplayValid)) &&
    !isReading &&
    !isSubmitting &&
    !isRefreshing

  let submitHint = null
  if (!isTitleValid) {
    submitHint = '페이지 이름을 입력해주세요.'
  } else if (isFileChanged && !isSearchValid) {
    submitHint = '조회에 사용할 정보를 2개 이상 선택해주세요.'
  } else if (isFileChanged && !isDisplayValid) {
    submitHint = `조회 결과에 표시할 정보는 ${MAX_DISPLAY_COLUMNS}개까지만 선택해주세요.`
  }

  return {
    effectiveTitle,
    isTitleValid,
    isTitleChanged,
    isFileChanged,
    isPlaceholdersChanged,
    placeholderDraft,
    effectivePlaceholders: { ...event?.searchPlaceholders, ...placeholderDraft },
    validSearch,
    isSearchValid,
    hasChanges,
    canSubmit,
    requiresConfirm: isFileChanged,
    submitHint,
  }
}

// '최신 정보 불러오기'로 받은 이벤트에 바꾸려던 이름이 이미 들어 있고 더 저장할 것이 없는지 판단한다.
// 이름은 저장됐는데 응답만 받지 못한 경우다. event 는 새로 불러오기 전의 이벤트, placeholderDraft 는 고친 입력 예시다.
export const isTitleAlreadySaved = ({
  event,
  nextEvent,
  editedTitle = null,
  isEditingTitle = false,
  titleInput = '',
  placeholderDraft = NO_SEARCH_PLACEHOLDERS,
  dataset = null,
}) => {
  if (dataset !== null || hasPlaceholdersLeft(nextEvent, placeholderDraft)) return false
  // 서버 이름이 그대로면 원래 이름을 다시 적은 것일 뿐 반영된 변경이 아니다.
  if (nextEvent.eventTitle === event.eventTitle) return false
  // 입력 중인 이름이 우선이고, 입력칸이 비어 있으면 앞서 확인한 이름을 본다.
  const typedTitle = isEditingTitle ? titleInput.trim() : ''
  return (typedTitle || editedTitle) === nextEvent.eventTitle
}

// '최신 정보 불러오기'로 받은 이벤트에 바꾸려던 입력 예시가 이미 들어 있고 더 저장할 것이 없는지 판단한다.
export const isPlaceholdersAlreadySaved = ({
  event,
  nextEvent,
  editedTitle = null,
  isEditingTitle = false,
  titleInput = '',
  placeholderDraft = NO_SEARCH_PLACEHOLDERS,
  dataset = null,
}) => {
  const title = (isEditingTitle ? titleInput.trim() : '') || editedTitle || nextEvent.eventTitle
  return (
    dataset === null &&
    title === nextEvent.eventTitle &&
    hasPlaceholdersLeft(event, placeholderDraft) &&
    !hasPlaceholdersLeft(nextEvent, placeholderDraft)
  )
}

export const getWorkOverlayCopy = ({
  isTitleChanged,
  isFileChanged,
  isPlaceholdersChanged = false,
  eventTitle,
  targetTitle,
}) => {
  if (isTitleChanged && (isFileChanged || isPlaceholdersChanged)) {
    return { message: '변경 사항을 저장하고 있어요', detail: targetTitle }
  }
  if (isFileChanged) {
    return { message: '명단을 새 파일로 바꾸고 있어요', detail: eventTitle }
  }
  if (isPlaceholdersChanged) {
    return { message: '입력 예시를 저장하고 있어요', detail: eventTitle }
  }
  return { message: '페이지 이름을 바꾸고 있어요', detail: targetTitle }
}

export const getSuccessToastMessage = ({
  isTitleChanged,
  isFileChanged,
  isPlaceholdersChanged = false,
}) => {
  if (isTitleChanged && (isFileChanged || isPlaceholdersChanged)) return '페이지가 수정되었습니다!'
  if (isFileChanged) return '파일이 변경되었습니다!'
  if (isPlaceholdersChanged) return '입력 예시가 수정되었습니다!'
  return '페이지 이름이 수정되었습니다!'
}

export const getRefreshToastMessage = ({ isTitleSaved, isPlaceholdersSaved = false }) => {
  if (isTitleSaved) return '최신 정보를 불러왔습니다. 변경한 이름이 이미 반영되어 있어요.'
  if (isPlaceholdersSaved) return '최신 정보를 불러왔습니다. 변경한 입력 예시가 이미 반영되어 있어요.'
  return '최신 정보를 불러왔습니다. 현재 설정을 확인한 뒤 다시 저장해 주세요.'
}

export const getServerMessage = (err) =>
  err?.response?.data?.error?.errorMessage || err?.response?.data?.message

// 409 와 응답 없는 실패, 504 는 저장 여부를 단정할 수 없으므로 최신 정보를 다시 불러오게 한다.
// 보낼 때 이미 오프라인이었으면 바뀌지 않은 것이 확실하므로 다시 불러오게 하지 않는다.
export const toSubmitError = (err, { isFileChanged = false, fileAlreadyReplaced = false } = {}) => {
  const serverMessage = getServerMessage(err)

  if (fileAlreadyReplaced) {
    const reason = isOfflineError(err) ? OFFLINE_MESSAGE : serverMessage
    return {
      needsRefresh: false,
      partialFileReplaced: true,
      message: reason
        ? `파일은 변경되었지만 페이지 이름 수정에 실패했습니다. (${reason})`
        : '파일은 변경되었지만 페이지 이름 수정에 실패했습니다. 다시 저장해 주세요.',
    }
  }

  // 이름을 저장한 뒤에 보낸 입력 예시를 저장하지 못했다. 답을 받지 못했으면 실패로 단정하지 않고 아래에서 알린다.
  if (err?.titleAlreadySaved && (isOfflineError(err) || !isResultUnknownError(err))) {
    // 입력 예시의 거절은 HTTP 200 으로 와서, 서버 문구가 updateSearchPlaceholders 가 던진 오류에 들어 있다.
    const rejection = err.isAxiosError === true ? serverMessage : err.message
    const reason = isOfflineError(err) ? OFFLINE_MESSAGE : rejection
    return {
      needsRefresh: false,
      message: `페이지 이름은 수정되었지만 입력 예시 수정에 실패했습니다. ${reason ? `(${reason})` : '다시 저장해 주세요.'}`,
    }
  }

  if (isFileChanged && err?.response?.status === 409) {
    return {
      needsRefresh: true,
      message:
        serverMessage ||
        '다른 명단 교체가 먼저 완료되었습니다. 최신 명단을 확인한 뒤 다시 시도해 주세요.',
    }
  }

  if (isOfflineError(err)) return { needsRefresh: false, message: OFFLINE_MESSAGE }

  if (isResultUnknownError(err)) {
    // 파일 교체의 시간 초과 문구는 replaceFileDataset 이 정한다.
    if (isFileChanged && isTimeoutError(err)) return { needsRefresh: true, message: err.message }
    if (err.isPlaceholdersError) {
      return {
        needsRefresh: true,
        message:
          '서버 응답을 받지 못해 입력 예시가 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.',
      }
    }
    return {
      needsRefresh: true,
      message: isFileChanged
        ? '서버 응답을 받지 못해 파일이 변경되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.'
        : '서버 응답을 받지 못해 이름이 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.',
    }
  }

  return {
    needsRefresh: false,
    message:
      serverMessage ||
      err?.message ||
      (isFileChanged ? '파일 변경에 실패했습니다.' : '페이지 이름 수정에 실패했습니다.'),
  }
}

// 명단 교체 요청을 보내고 결과를 가른다. send 는 서버 응답 본문을 돌려주는 전송 함수, invalidateCache 는 대시보드 목록 캐시를 비우는 함수다.
export const submitFileReplace = async ({ send, invalidateCache }) => {
  const res = await send().catch((error) => {
    // 결과를 몰라도 서버에서는 바뀌었을 수 있다. 이후 대시보드로 이동했을 때 옛 행 수가 남지 않게 목록 캐시를 비운다.
    if (isResultUnknownError(error)) invalidateCache()
    throw error
  })

  if (res?.success !== true) {
    throw new Error(res?.error?.errorMessage || '파일 변경에 실패했습니다.')
  }

  invalidateCache()
  return res.data
}

// 이름을 먼저, 입력 예시를 나중에 저장한다. 바뀐 것만 보낸다. 파일, 시트, 폼 상세정보 화면이 함께 쓴다.
// 입력 예시에서 실패하면 toSubmitError 가 알 수 있게 오류에 표시한다. 이름은 이미 저장됐으므로 화면이 옮겨 적어야 한다.
export const saveTitleAndPlaceholders = async ({
  eventId,
  isTitleChanged,
  targetTitle,
  updateTitle,
  isPlaceholdersChanged,
  searchPlaceholders,
  updatePlaceholders,
}) => {
  if (isTitleChanged) await updateTitle({ eventId, eventTitle: targetTitle })
  if (!isPlaceholdersChanged) return

  try {
    await updatePlaceholders({ eventId, searchPlaceholders })
  } catch (err) {
    if (err && typeof err === 'object') {
      err.isPlaceholdersError = true
      err.titleAlreadySaved = isTitleChanged
    }
    throw err
  }
}

// 파일 교체는 검증·충돌 가능성이 높으므로 먼저 실행하고, 성공한 뒤 이름 수정을 호출한다.
// 명단을 바꾸면 입력 예시는 파일 교체 요청에 함께 보낸다.
export const saveFileEventEdits = async ({
  eventId,
  isFileChanged,
  isTitleChanged,
  dataset,
  validSearch,
  displayValue,
  searchPlaceholders,
  replaceFile,
  ...pageEdits
}) => {
  if (isFileChanged) {
    await replaceFile({
      eventId,
      file: dataset.file,
      searchColumns: validSearch,
      displayColumns: displayValue.length ? displayValue : null,
      searchPlaceholders,
    })
  }

  try {
    await saveTitleAndPlaceholders({ eventId, isTitleChanged, searchPlaceholders, ...pageEdits })
  } catch (err) {
    if (isFileChanged && err && typeof err === 'object') {
      err.fileAlreadyReplaced = true
    }
    throw err
  }
}
