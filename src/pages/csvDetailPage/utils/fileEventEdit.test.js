import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  OFFLINE_MESSAGE,
  REPLACE_TIMEOUT_MESSAGE,
  TIMEOUT_MESSAGE,
} from '../../../apis/requestTimeout.js'
import { toSearchPlaceholders } from '../../../utils/searchPlaceholders.js'
import {
  EMPTY_SEARCH_VALUE,
  getBlockedReason,
  getEditState,
  getRefreshToastMessage,
  getSuccessToastMessage,
  getWorkOverlayCopy,
  isPlaceholdersAlreadySaved,
  isTitleAlreadySaved,
  saveFileEventEdits,
  saveTitleAndPlaceholders,
  submitFileReplace,
  toFileSelection,
  toSearchValue,
  toSubmitError,
} from './fileEventEdit.js'

const sampleEvent = {
  id: 'preview-file-002',
  eventTitle: '장학금 선발 결과',
  eventType: 'FILE',
  isActive: true,
  searchColumns: ['이름', '학번'],
  displayColumns: ['합격 여부'],
  searchPlaceholders: { 학번: '예) 24' },
}

const sampleDataset = {
  file: { name: 'next.csv' },
  fileName: '2026 2학기 장학금 선발 결과.xlsx',
  headers: ['이름', '학번', '합격 여부'],
  rowCount: 10,
  previewRows: [],
}

test('활성 FILE 이벤트만 수정할 수 있고 FORM·종료 이벤트는 차단한다', () => {
  assert.equal(getBlockedReason(sampleEvent), null)
  assert.match(getBlockedReason({ ...sampleEvent, eventType: 'FORM' }), /파일로 만든 페이지/)
  assert.match(getBlockedReason({ ...sampleEvent, isActive: false }), /종료된 페이지/)
})

test('변경 사항이 없으면 저장이 비활성화되고 별도 안내 문구는 띄우지 않는다', () => {
  const state = getEditState({ event: sampleEvent })
  assert.equal(state.hasChanges, false)
  assert.equal(state.canSubmit, false)
  assert.equal(state.requiresConfirm, false)
  assert.equal(state.submitHint, null)
})

test('이름만 수정하면 파일 없이도 확인 모달 없이 저장할 수 있다', () => {
  const state = getEditState({
    event: sampleEvent,
    editedTitle: '2026 2학기 장학금 선발 결과',
  })
  assert.equal(state.isTitleChanged, true)
  assert.equal(state.isFileChanged, false)
  assert.equal(state.canSubmit, true)
  assert.equal(state.requiresConfirm, false)
  assert.equal(state.submitHint, null)
})

test('인라인 이름 입력 중 공백만 남기면 파일이 첨부되어 있어도 저장을 막는다', () => {
  const state = getEditState({
    event: sampleEvent,
    isEditingTitle: true,
    titleInput: '   ',
    dataset: sampleDataset,
    searchValue: toSearchValue(['이름', '학번']),
  })
  assert.equal(state.isTitleValid, false)
  assert.equal(state.canSubmit, false)
  assert.equal(state.submitHint, '페이지 이름을 입력해주세요.')
})

test('확인한 이름 초안이 있으면 입력칸을 비우거나 원래 이름을 적어도 이탈은 막고 저장은 할 수 없다', () => {
  const empty = getEditState({
    event: sampleEvent,
    editedTitle: 'A',
    isEditingTitle: true,
    titleInput: '  ',
  })
  assert.equal(empty.hasChanges, true)
  assert.equal(empty.canSubmit, false)
  assert.equal(empty.submitHint, '페이지 이름을 입력해주세요.')

  const original = getEditState({
    event: sampleEvent,
    editedTitle: 'A',
    isEditingTitle: true,
    titleInput: sampleEvent.eventTitle,
  })
  assert.equal(original.hasChanges, true)
  assert.equal(original.canSubmit, false)
  assert.equal(original.submitHint, null)
})

test('확인한 이름 초안 없이 입력칸만 비운 것은 지킬 변경으로 보지 않는다', () => {
  const state = getEditState({ event: sampleEvent, isEditingTitle: true, titleInput: '' })
  assert.equal(state.hasChanges, false)
  assert.equal(state.canSubmit, false)
})

test('인라인 이름 입력 중 다른 이름을 적고 확인을 안 눌러도 즉시 저장 가능 상태가 된다', () => {
  const state = getEditState({
    event: sampleEvent,
    isEditingTitle: true,
    titleInput: '  장학금 최종 발표  ',
  })
  assert.equal(state.effectiveTitle, '장학금 최종 발표')
  assert.equal(state.isTitleChanged, true)
  assert.equal(state.canSubmit, true)
  assert.equal(state.submitHint, null)
})

test('앞뒤 공백만 다른 원래 이름은 변경으로 보지 않는다', () => {
  const state = getEditState({
    event: sampleEvent,
    isEditingTitle: true,
    titleInput: '  장학금 선발 결과  ',
  })
  assert.equal(state.isTitleChanged, false)
  assert.equal(state.canSubmit, false)
})

test('새 파일을 첨부하면 조회 컬럼 2개 이상일 때만 저장할 수 있고 확인 모달이 필요하다', () => {
  const invalid = getEditState({
    event: sampleEvent,
    dataset: sampleDataset,
    searchValue: ['이름', '선택', '선택'],
  })
  assert.equal(invalid.canSubmit, false)
  assert.equal(invalid.submitHint, '조회에 사용할 정보를 2개 이상 선택해주세요.')

  const valid = getEditState({
    event: sampleEvent,
    dataset: sampleDataset,
    searchValue: toSearchValue(['이름', '학번']),
  })
  assert.equal(valid.canSubmit, true)
  assert.equal(valid.requiresConfirm, true)
  assert.equal(valid.submitHint, null)
})

test('새 파일을 첨부하면 표시 컬럼이 3개 이하일 때만 저장할 수 있다', () => {
  const stateWith = (displayValue, dataset = sampleDataset) =>
    getEditState({
      event: sampleEvent,
      editedTitle: '새 이름',
      dataset,
      searchValue: toSearchValue(['이름', '학번']),
      displayValue,
    })

  const over = stateWith(['a', 'b', 'c', 'd'])
  assert.equal(over.canSubmit, false)
  assert.equal(over.submitHint, '조회 결과에 표시할 정보는 3개까지만 선택해주세요.')

  const max = stateWith(['a', 'b', 'c'])
  assert.equal(max.canSubmit, true)
  assert.equal(max.submitHint, null)

  // 이름만 바꿀 때는 표시 컬럼을 보내지 않으므로 막지 않는다.
  assert.equal(stateWith(['a', 'b', 'c', 'd'], null).canSubmit, true)
})

test('파일을 읽거나 제출·새로고침 중에는 저장을 비활성화한다', () => {
  for (const flag of ['isReading', 'isSubmitting', 'isRefreshing']) {
    const state = getEditState({
      event: sampleEvent,
      editedTitle: '새 이름',
      [flag]: true,
    })
    assert.equal(state.canSubmit, false)
  }
})

test('이름만 수정 시 이름 수정 API만 호출한다', async () => {
  const calls = []
  await saveFileEventEdits({
    eventId: sampleEvent.id,
    isFileChanged: false,
    isTitleChanged: true,
    targetTitle: '새 이름',
    dataset: null,
    validSearch: [],
    displayValue: [],
    replaceFile: async () => calls.push('file'),
    updateTitle: async (payload) => calls.push(['title', payload]),
  })
  assert.deepEqual(calls, [['title', { eventId: 'preview-file-002', eventTitle: '새 이름' }]])
})

test('파일만 변경 시 파일 교체 API만 호출한다', async () => {
  const calls = []
  await saveFileEventEdits({
    eventId: sampleEvent.id,
    isFileChanged: true,
    isTitleChanged: false,
    targetTitle: sampleEvent.eventTitle,
    dataset: sampleDataset,
    validSearch: ['이름', '학번'],
    displayValue: [],
    searchPlaceholders: { 학번: '숫자만' },
    replaceFile: async (payload) => calls.push(['file', payload]),
    updateTitle: async () => calls.push('title'),
    updatePlaceholders: async () => calls.push('placeholders'),
  })
  assert.deepEqual(calls, [
    [
      'file',
      {
        eventId: 'preview-file-002',
        file: sampleDataset.file,
        searchColumns: ['이름', '학번'],
        displayColumns: null,
        searchPlaceholders: { 학번: '숫자만' },
      },
    ],
  ])
})

test('이름과 파일을 함께 수정하면 파일 교체를 먼저 수행한 뒤 이름을 수정한다', async () => {
  const calls = []
  await saveFileEventEdits({
    eventId: sampleEvent.id,
    isFileChanged: true,
    isTitleChanged: true,
    targetTitle: '2학기 선발 결과',
    dataset: sampleDataset,
    validSearch: ['이름', '학번'],
    displayValue: ['합격 여부'],
    replaceFile: async () => calls.push('file'),
    updateTitle: async () => calls.push('title'),
  })
  assert.deepEqual(calls, ['file', 'title'])
})

test('파일 교체가 실패하면 이름 수정 API를 호출하지 않는다', async () => {
  const calls = []
  await assert.rejects(
    saveFileEventEdits({
      eventId: sampleEvent.id,
      isFileChanged: true,
      isTitleChanged: true,
      targetTitle: '2학기 선발 결과',
      dataset: sampleDataset,
      validSearch: ['이름', '학번'],
      displayValue: [],
      replaceFile: async () => {
        calls.push('file')
        throw new Error('409 conflict')
      },
      updateTitle: async () => calls.push('title'),
    }),
    (err) => {
      assert.equal(err.fileAlreadyReplaced, undefined)
      return true
    },
  )
  assert.deepEqual(calls, ['file'])
})

test('파일 교체 성공 뒤 이름 수정만 실패하면 fileAlreadyReplaced 표시와 안내 메시지를 만든다', async () => {
  let caught
  try {
    await saveFileEventEdits({
      eventId: sampleEvent.id,
      isFileChanged: true,
      isTitleChanged: true,
      targetTitle: '2학기 선발 결과',
      dataset: sampleDataset,
      validSearch: ['이름', '학번'],
      displayValue: [],
      replaceFile: async () => {},
      updateTitle: async () => {
        throw new Error('이름 수정 실패')
      },
    })
  } catch (err) {
    caught = err
  }

  assert.equal(caught.fileAlreadyReplaced, true)
  const submitError = toSubmitError(caught, {
    isFileChanged: true,
    fileAlreadyReplaced: caught.fileAlreadyReplaced,
  })
  assert.equal(submitError.partialFileReplaced, true)
  assert.match(submitError.message, /파일은 변경되었지만 페이지 이름 수정에 실패/)
})

test('최신 정보에 바꾸려던 이름이 이미 들어 있으면 더 저장할 것이 없다고 본다', () => {
  const nextEvent = { ...sampleEvent, eventTitle: 'A' }
  const check = (draft) => isTitleAlreadySaved({ event: sampleEvent, nextEvent, ...draft })

  assert.equal(check({ editedTitle: 'A' }), true)
  // 저장에 실패한 뒤 연필을 다시 눌러 같은 이름을 보고 있거나, 앞뒤 공백만 더한 경우
  assert.equal(check({ editedTitle: 'A', isEditingTitle: true, titleInput: ' A ' }), true)
  assert.equal(check({ isEditingTitle: true, titleInput: 'A' }), true)
  // 입력칸을 비워 둔 동안에는 확인한 이름을 기준으로 본다
  assert.equal(check({ editedTitle: 'A', isEditingTitle: true, titleInput: '' }), true)
})

test('저장할 이름이나 새 파일이 남아 있으면 이미 반영된 것으로 보지 않는다', () => {
  const nextEvent = { ...sampleEvent, eventTitle: 'A' }
  const check = (draft) => isTitleAlreadySaved({ event: sampleEvent, nextEvent, ...draft })

  assert.equal(check({}), false)
  assert.equal(check({ editedTitle: 'B' }), false)
  assert.equal(check({ editedTitle: 'A', isEditingTitle: true, titleInput: 'B' }), false)
  assert.equal(check({ editedTitle: 'A', dataset: sampleDataset }), false)
})

test('서버 이름이 그대로면 원래 이름을 다시 적었어도 이미 반영된 것으로 보지 않는다', () => {
  assert.equal(
    isTitleAlreadySaved({
      event: sampleEvent,
      nextEvent: { ...sampleEvent },
      editedTitle: 'A',
      isEditingTitle: true,
      titleInput: sampleEvent.eventTitle,
    }),
    false,
  )
})

test('입력 예시만 고쳐도 확인 창 없이 저장할 수 있고 떠날 때 묻는다', () => {
  const editing = getEditState({ event: sampleEvent, placeholderInputs: { 이름: '예) 김리스트' } })
  assert.equal(editing.isPlaceholdersChanged, true)
  assert.equal(editing.isTitleChanged, false)
  assert.equal(editing.hasChanges, true)
  assert.equal(editing.canSubmit, true)
  assert.equal(editing.requiresConfirm, false)
  assert.equal(editing.submitHint, null)
  // 바꾸지 않은 항목의 예시도 함께 보내야 남는다.
  assert.deepEqual(editing.effectivePlaceholders, { 학번: '예) 24', 이름: '예) 김리스트' })

  const removed = getEditState({ event: sampleEvent, editedPlaceholders: { 학번: '' } })
  assert.equal(removed.isPlaceholdersChanged, true)
  assert.equal(removed.canSubmit, true)
})

test('저장된 예시와 같게 적었으면 변경으로 보지 않는다', () => {
  for (const edits of [
    { placeholderInputs: { 학번: ' 예) 24 ' } },
    { placeholderInputs: { 이름: '  ' } },
    // 확인한 것을 다시 원래대로 고친 뒤 확인했다.
    { editedPlaceholders: { 학번: '예) 24' } },
  ]) {
    const state = getEditState({ event: sampleEvent, ...edits })
    assert.equal(state.isPlaceholdersChanged, false, JSON.stringify(edits))
    assert.equal(state.hasChanges, false, JSON.stringify(edits))
    assert.equal(state.canSubmit, false, JSON.stringify(edits))
  }
})

test('확인한 예시가 있으면 다시 고치는 칸에서 원래대로 적어도 이탈을 막는다', () => {
  const state = getEditState({
    event: sampleEvent,
    editedPlaceholders: { 학번: '숫자만' },
    placeholderInputs: { 학번: '예) 24' },
  })
  assert.equal(state.hasChanges, true)
  assert.equal(state.canSubmit, false)
})

test('파일도 바꾸면 예시는 파일 교체에 함께 가므로 따로 저장하지 않는다', () => {
  const state = getEditState({
    event: sampleEvent,
    editedPlaceholders: { 학번: '숫자만' },
    dataset: sampleDataset,
    searchValue: toSearchValue(['이름', '학번']),
  })
  assert.equal(state.isPlaceholdersChanged, false)
  assert.equal(state.canSubmit, true)
  assert.equal(state.requiresConfirm, true)
})

// 위 카드에서 edited 를 확인하고 inputs 를 고치던 중에 새 파일을 읽은 뒤의 고른 항목
const openNewFile = ({ edited = {}, inputs = {}, headers = sampleDataset.headers, ...rest } = {}) =>
  toFileSelection({
    event: sampleEvent,
    current: null,
    headers,
    placeholderDraft: getEditState({
      event: sampleEvent,
      editedPlaceholders: edited,
      placeholderInputs: inputs,
    }).placeholderDraft,
    placeholderInputs: inputs,
    ...rest,
  })
// 새 파일을 저장할 때 보내는 예시. event 는 그때 화면이 가진 페이지다.
const getFilePlaceholders = (event, { searchValue, displayValue, placeholders }) => {
  const { validSearch, effectivePlaceholders } = getEditState({
    event,
    dataset: sampleDataset,
    searchValue,
    displayValue,
    placeholderInputs: placeholders,
  })
  return toSearchPlaceholders(validSearch, effectivePlaceholders)
}

test('새 파일을 고르는 동안 다른 곳에서 고친 예시는 되돌리지 않고 고친 항목만 덮어 쓴다', () => {
  const selection = openNewFile({ inputs: { 이름: '예) 김리스트' } })
  assert.deepEqual(getFilePlaceholders(sampleEvent, selection), {
    이름: '예) 김리스트',
    학번: '예) 24',
  })

  // 저장의 답을 받지 못해 최신 정보를 불러왔더니 학번의 예시가 바뀌어 있다.
  const nextEvent = { ...sampleEvent, searchPlaceholders: { 학번: '다른 탭에서 고침' } }
  assert.deepEqual(getFilePlaceholders(nextEvent, selection), {
    이름: '예) 김리스트',
    학번: '다른 탭에서 고침',
  })
  // 다른 곳에서 지운 예시도 되살리지 않는다.
  assert.deepEqual(getFilePlaceholders({ ...sampleEvent, searchPlaceholders: {} }, selection), {
    이름: '예) 김리스트',
  })
})

test('새 파일을 고르는 동안 지운 예시는 최신 정보를 불러와도 되살아나지 않는다', () => {
  const nextEvent = { ...sampleEvent, searchPlaceholders: { 학번: '다른 탭에서 고침' } }
  // 위 카드에서 지우고 확인했거나, 지우던 중이거나, 새 파일의 칸에서 지웠다.
  const removed = [
    openNewFile({ edited: { 학번: '' } }),
    openNewFile({ inputs: { 학번: '' } }),
    { ...openNewFile(), placeholders: { 학번: '' } },
  ]
  for (const selection of removed) {
    assert.deepEqual(getFilePlaceholders(sampleEvent, selection), {})
    assert.deepEqual(getFilePlaceholders(nextEvent, selection), {})
  }
})

test('새 파일을 읽으면 저장된 항목 중 파일에 있는 것과 위 카드에서 고친 예시에서 시작한다', () => {
  assert.deepEqual(openNewFile({ edited: { 학번: '숫자만' }, inputs: { 이름: '예) 김리스트' } }), {
    searchValue: ['이름', '학번', '선택'],
    displayValue: ['합격 여부'],
    placeholders: { 학번: '숫자만', 이름: '예) 김리스트' },
  })
  assert.deepEqual(openNewFile({ headers: ['이름', '소속'] }), {
    searchValue: ['이름', '선택', '선택'],
    displayValue: [],
    placeholders: {},
  })
})

test('다른 파일을 다시 읽으면 고르던 것에서 이어진다', () => {
  // 새 파일에만 있는 항목의 예시까지 적었고, 다음 파일을 읽지 못한 사이 위 카드에서 학번의 예시를 고치고 있다.
  const current = {
    searchValue: ['선택', '이름', '소속'],
    displayValue: ['합격 여부'],
    placeholders: { 소속: '학과 이름', 학번: '숫자만' },
  }
  const selection = openNewFile({
    current,
    inputs: { 학번: '예) 2024' },
    headers: ['이름', '학번', '소속'],
  })
  assert.deepEqual(selection, {
    searchValue: ['이름', '소속', '선택'],
    displayValue: [],
    placeholders: { 소속: '학과 이름', 학번: '예) 2024' },
  })
  assert.deepEqual(getFilePlaceholders(sampleEvent, selection), { 소속: '학과 이름' })
  // 뺐던 항목을 다시 고르면 고친 예시가 그대로 있다.
  const restored = { ...selection, searchValue: toSearchValue(['이름', '학번']) }
  assert.deepEqual(getFilePlaceholders(sampleEvent, restored), { 학번: '예) 2024' })
})

// 이름과 예시를 저장하고 부른 순서를 돌려준다.
const savePageEdits = async (patch) => {
  const calls = []
  const promise = saveTitleAndPlaceholders({
    eventId: sampleEvent.id,
    isTitleChanged: false,
    targetTitle: '새 이름',
    updateTitle: async (payload) => calls.push(['title', payload]),
    isPlaceholdersChanged: false,
    searchPlaceholders: { 학번: '숫자만' },
    updatePlaceholders: async (payload) => calls.push(['placeholders', payload]),
    ...patch,
  })
  return { calls, error: await promise.then(() => null, (err) => err) }
}
const TITLE_CALL = ['title', { eventId: sampleEvent.id, eventTitle: '새 이름' }]
const PLACEHOLDERS_CALL = ['placeholders', { eventId: sampleEvent.id, searchPlaceholders: { 학번: '숫자만' } }]

test('이름과 예시는 바뀐 것만, 이름부터 보낸다', async () => {
  assert.deepEqual((await savePageEdits({ isPlaceholdersChanged: true })).calls, [PLACEHOLDERS_CALL])
  assert.deepEqual((await savePageEdits({ isTitleChanged: true })).calls, [TITLE_CALL])
  const both = await savePageEdits({ isTitleChanged: true, isPlaceholdersChanged: true })
  assert.deepEqual(both.calls, [TITLE_CALL, PLACEHOLDERS_CALL])
})

test('이름을 저장하지 못하면 예시를 보내지 않는다', async () => {
  const { calls, error } = await savePageEdits({
    isTitleChanged: true,
    isPlaceholdersChanged: true,
    updateTitle: async () => {
      throw new Error('이름 수정 실패')
    },
  })
  assert.deepEqual(calls, [])
  assert.equal(error.titleAlreadySaved, undefined)
  assert.equal(toSubmitError(error).message, '이름 수정 실패')
})

test('최신 정보에 고치던 예시가 이미 들어 있으면 더 저장할 것이 없다고 본다', () => {
  const nextEvent = { ...sampleEvent, searchPlaceholders: { 학번: '숫자만' } }
  const placeholderDraft = { 학번: ' 숫자만 ' }
  const check = (draft) =>
    isPlaceholdersAlreadySaved({ event: sampleEvent, nextEvent, placeholderDraft, ...draft })

  assert.equal(check(), true)
  // 이름을 먼저 저장하고 예시의 답을 받지 못한 경우
  assert.equal(check({ editedTitle: sampleEvent.eventTitle }), true)

  assert.equal(check({ placeholderDraft: { 학번: '예) 2024' } }), false)
  assert.equal(check({ placeholderDraft: {} }), false)
  assert.equal(check({ nextEvent: sampleEvent }), false)
  // 이름이나 새 파일은 아직 저장하지 않았다.
  assert.equal(check({ editedTitle: '새 이름' }), false)
  assert.equal(check({ isEditingTitle: true, titleInput: '새 이름' }), false)
  assert.equal(check({ dataset: sampleDataset }), false)
  // 이름은 반영됐어도 예시가 남아 있으면 이름만 반영됐다고 알리지 않는다.
  assert.equal(
    isTitleAlreadySaved({
      event: sampleEvent,
      nextEvent: { ...sampleEvent, eventTitle: 'A' },
      editedTitle: 'A',
      placeholderDraft,
    }),
    false,
  )
})

test('상황별 오버레이 문구·완료 토스트·오류 변환을 구분한다', () => {
  assert.equal(
    getWorkOverlayCopy({ isTitleChanged: true, isFileChanged: false, targetTitle: 'A' }).message,
    '페이지 이름을 바꾸고 있어요',
  )
  assert.equal(
    getWorkOverlayCopy({ isTitleChanged: false, isFileChanged: true, eventTitle: 'B' }).message,
    '명단을 새 파일로 바꾸고 있어요',
  )
  assert.equal(
    getWorkOverlayCopy({ isTitleChanged: true, isFileChanged: true, targetTitle: 'A' }).message,
    '변경 사항을 저장하고 있어요',
  )

  const onlyPlaceholders = { isTitleChanged: false, isFileChanged: false, isPlaceholdersChanged: true }
  assert.deepEqual(getWorkOverlayCopy({ ...onlyPlaceholders, eventTitle: 'B', targetTitle: 'B' }), {
    message: '입력 예시를 저장하고 있어요',
    detail: 'B',
  })
  const withTitle = { ...onlyPlaceholders, isTitleChanged: true }
  assert.deepEqual(getWorkOverlayCopy({ ...withTitle, eventTitle: 'B', targetTitle: 'A' }), {
    message: '변경 사항을 저장하고 있어요',
    detail: 'A',
  })
  assert.equal(getSuccessToastMessage(onlyPlaceholders), '입력 예시가 수정되었습니다!')
  assert.equal(getSuccessToastMessage(withTitle), '페이지가 수정되었습니다!')

  assert.equal(getSuccessToastMessage({ isTitleChanged: true, isFileChanged: false }), '페이지 이름이 수정되었습니다!')
  assert.equal(getSuccessToastMessage({ isTitleChanged: false, isFileChanged: true }), '파일이 변경되었습니다!')
  assert.equal(getSuccessToastMessage({ isTitleChanged: true, isFileChanged: true }), '페이지가 수정되었습니다!')

  assert.match(getRefreshToastMessage({ isTitleSaved: true }), /이미 반영되어 있어요/)
  assert.match(getRefreshToastMessage({ isTitleSaved: false }), /다시 저장해 주세요/)
  assert.match(
    getRefreshToastMessage({ isTitleSaved: false, isPlaceholdersSaved: true }),
    /변경한 입력 예시가 이미 반영되어 있어요/,
  )

  assert.equal(toSubmitError({ response: { status: 409 } }, { isFileChanged: true }).needsRefresh, true)
  assert.equal(toSubmitError({ isAxiosError: true }, { isFileChanged: false }).needsRefresh, true)
  assert.deepEqual(toSearchValue(['이름']), ['이름', '선택', '선택'])
  assert.deepEqual(EMPTY_SEARCH_VALUE, ['선택', '선택', '선택'])
})

test('파일 교체가 시간 초과되면 요청이 정한 문구를 쓰고 최신 정보를 다시 불러오게 한다', () => {
  const timeout = { isAxiosError: true, code: 'ECONNABORTED', message: REPLACE_TIMEOUT_MESSAGE }
  assert.deepEqual(toSubmitError(timeout, { isFileChanged: true }), {
    needsRefresh: true,
    message: REPLACE_TIMEOUT_MESSAGE,
  })

  // 네트워크 오류와 이름만 바꾼 요청은 기존 문구를 쓴다.
  const networkError = { isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' }
  assert.match(toSubmitError(networkError, { isFileChanged: true }).message, /파일이 변경되었는지 확인할 수 없습니다/)
  assert.match(toSubmitError(timeout, { isFileChanged: false }).message, /이름이 수정되었는지 확인할 수 없습니다/)
})

// 명단 교체 요청을 보내고, 목록 캐시를 비운 횟수를 함께 돌려준다.
const replaceWith = (send) => {
  const calls = { invalidate: 0 }
  const promise = submitFileReplace({
    send,
    invalidateCache: () => {
      calls.invalidate += 1
    },
  })
  return { promise, calls }
}

const axiosError = (message, fields) => Object.assign(new Error(message), { isAxiosError: true, ...fields })
const rejectedBy = (status, errorCode, errorMessage) =>
  axiosError(errorMessage, {
    response: { status, data: { success: false, error: { errorCode, errorMessage } } },
  })
const offlineError = () =>
  axiosError('Network Error', { code: 'ERR_NETWORK', config: { _sentOffline: true, _failedAfterMs: 10 } })
const FILE_UNKNOWN_MESSAGE =
  '서버 응답을 받지 못해 파일이 변경되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.'

test('명단 교체가 끝나면 응답의 data 를 돌려주고 목록 캐시를 한 번 비운다', async () => {
  const { promise, calls } = replaceWith(async () => ({ success: true, data: { count: 10 } }))
  assert.deepEqual(await promise, { count: 10 })
  assert.equal(calls.invalidate, 1)
})

test('명단 교체의 success: false 응답은 서버 문구로 실패하고 목록 캐시를 비우지 않는다', async () => {
  const { promise, calls } = replaceWith(async () => ({
    success: false,
    error: { errorMessage: '종료된 페이지입니다.' },
  }))
  await assert.rejects(promise, { message: '종료된 페이지입니다.' })
  assert.equal(calls.invalidate, 0)
})

// invalidate 는 목록 캐시를 비우는 횟수, needsRefresh 는 '최신 정보 불러오기'를 보일지다.
for (const { name, error, invalidate, needsRefresh, message } of [
  {
    name: '시간 초과',
    error: axiosError(REPLACE_TIMEOUT_MESSAGE, { code: 'ECONNABORTED' }),
    invalidate: 1,
    needsRefresh: true,
    message: REPLACE_TIMEOUT_MESSAGE,
  },
  {
    name: '응답 없는 실패',
    error: axiosError('Network Error', { code: 'ERR_NETWORK', config: { _sentOffline: false, _failedAfterMs: 10 } }),
    invalidate: 1,
    needsRefresh: true,
    message: FILE_UNKNOWN_MESSAGE,
  },
  {
    name: '504',
    error: axiosError('Request failed with status code 504', {
      response: { status: 504, data: '<html>504 Gateway Time-out</html>' },
    }),
    invalidate: 1,
    needsRefresh: true,
    message: FILE_UNKNOWN_MESSAGE,
  },
  {
    name: '보낼 때 오프라인',
    error: offlineError(),
    invalidate: 0,
    needsRefresh: false,
    message: OFFLINE_MESSAGE,
  },
  {
    name: '400',
    error: rejectedBy(400, 'EVENT-400', '2행: 값이 3개입니다.'),
    invalidate: 0,
    needsRefresh: false,
    message: '2행: 값이 3개입니다.',
  },
  {
    // 다른 명단 교체가 먼저 끝났다. 이 요청은 저장되지 않았지만 화면의 정보는 옛것이다.
    name: '409',
    error: rejectedBy(409, 'EVENT-409', '다른 명단 교체가 먼저 완료되었습니다.'),
    invalidate: 0,
    needsRefresh: true,
    message: '다른 명단 교체가 먼저 완료되었습니다.',
  },
  {
    name: '요청 수 제한 429',
    error: rejectedBy(429, 'RATE_LIMITED', '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.'),
    invalidate: 0,
    needsRefresh: false,
    message: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
  },
]) {
  test(`명단 교체 실패의 목록 캐시와 안내: ${name}`, async () => {
    const { promise, calls } = replaceWith(async () => {
      throw error
    })
    await assert.rejects(promise, (thrown) => thrown === error)
    assert.equal(calls.invalidate, invalidate)
    assert.deepEqual(toSubmitError(error, { isFileChanged: true }), { needsRefresh, message })
  })
}

const TITLE_UNKNOWN_MESSAGE =
  '서버 응답을 받지 못해 이름이 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.'

// 파일, 폼, 시트 상세정보 화면이 이름만 고칠 때 함께 쓴다.
for (const { name, error, needsRefresh, message } of [
  {
    name: '시간 초과',
    error: axiosError(TIMEOUT_MESSAGE, { code: 'ECONNABORTED' }),
    needsRefresh: true,
    message: TITLE_UNKNOWN_MESSAGE,
  },
  {
    name: '응답 없는 실패',
    error: axiosError('Network Error', { code: 'ERR_NETWORK' }),
    needsRefresh: true,
    message: TITLE_UNKNOWN_MESSAGE,
  },
  {
    name: '504',
    error: axiosError('Request failed with status code 504', {
      response: { status: 504, data: '<html>504 Gateway Time-out</html>' },
    }),
    needsRefresh: true,
    message: TITLE_UNKNOWN_MESSAGE,
  },
  { name: '보낼 때 오프라인', error: offlineError(), needsRefresh: false, message: OFFLINE_MESSAGE },
  {
    name: '400',
    error: rejectedBy(400, 'EVENT-400', '페이지 이름은 255자까지 쓸 수 있습니다.'),
    needsRefresh: false,
    message: '페이지 이름은 255자까지 쓸 수 있습니다.',
  },
  {
    name: '중복 요청 차단',
    error: new Error('중복 요청 차단됨'),
    needsRefresh: false,
    message: '중복 요청 차단됨',
  },
]) {
  test(`이름만 고치지 못했을 때의 안내: ${name}`, () => {
    assert.deepEqual(toSubmitError(error), { needsRefresh, message })
  })
}

test('파일은 바뀌고 이름만 보낼 때 오프라인이었으면 연결을 확인하게 한다', () => {
  const getMessage = (error) =>
    toSubmitError(error, { isFileChanged: true, fileAlreadyReplaced: true }).message
  assert.equal(getMessage(offlineError()), `파일은 변경되었지만 페이지 이름 수정에 실패했습니다. (${OFFLINE_MESSAGE})`)
  assert.equal(
    getMessage(axiosError('Network Error', { code: 'ERR_NETWORK' })),
    '파일은 변경되었지만 페이지 이름 수정에 실패했습니다. 다시 저장해 주세요.',
  )
})

const PLACEHOLDERS_UNKNOWN_MESSAGE =
  '서버 응답을 받지 못해 입력 예시가 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.'

for (const { name, error, alone, afterTitle } of [
  {
    name: '응답 없는 실패',
    error: () => axiosError('Network Error', { code: 'ERR_NETWORK' }),
    alone: { needsRefresh: true, message: PLACEHOLDERS_UNKNOWN_MESSAGE },
    afterTitle: { needsRefresh: true, message: PLACEHOLDERS_UNKNOWN_MESSAGE },
  },
  {
    name: '보낼 때 오프라인',
    error: offlineError,
    alone: { needsRefresh: false, message: OFFLINE_MESSAGE },
    afterTitle: {
      needsRefresh: false,
      message: `페이지 이름은 수정되었지만 입력 예시 수정에 실패했습니다. (${OFFLINE_MESSAGE})`,
    },
  },
  {
    name: '500',
    error: () => rejectedBy(500, 'COMMON-500', '서버 내부 오류입니다.'),
    alone: { needsRefresh: false, message: '서버 내부 오류입니다.' },
    afterTitle: {
      needsRefresh: false,
      message: '페이지 이름은 수정되었지만 입력 예시 수정에 실패했습니다. (서버 내부 오류입니다.)',
    },
  },
  {
    // updateSearchPlaceholders 가 200 의 success: false 를 서버 문구로 바꿔 던진다.
    name: '200 으로 온 거절',
    error: () => new Error('입력 예시에 쓸 수 없는 문자가 있습니다.'),
    alone: { needsRefresh: false, message: '입력 예시에 쓸 수 없는 문자가 있습니다.' },
    afterTitle: {
      needsRefresh: false,
      message: '페이지 이름은 수정되었지만 입력 예시 수정에 실패했습니다. (입력 예시에 쓸 수 없는 문자가 있습니다.)',
    },
  },
]) {
  test(`입력 예시를 고치지 못했을 때의 안내: ${name}`, async () => {
    const failWith = async (isTitleChanged) => {
      const { error: thrown } = await savePageEdits({
        isTitleChanged,
        isPlaceholdersChanged: true,
        updatePlaceholders: async () => {
          throw error()
        },
      })
      assert.equal(thrown.titleAlreadySaved, isTitleChanged)
      return toSubmitError(thrown)
    }
    assert.deepEqual(await failWith(false), alone)
    assert.deepEqual(await failWith(true), afterTitle)
  })
}
