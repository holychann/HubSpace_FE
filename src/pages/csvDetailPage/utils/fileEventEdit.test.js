import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REPLACE_TIMEOUT_MESSAGE } from '../../../apis/requestTimeout.js'
import {
  EMPTY_SEARCH_VALUE,
  getBlockedReason,
  getEditState,
  getRefreshToastMessage,
  getSuccessToastMessage,
  getWorkOverlayCopy,
  isTitleAlreadySaved,
  saveFileEventEdits,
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
    replaceFile: async (payload) => calls.push(['file', payload]),
    updateTitle: async () => calls.push('title'),
  })
  assert.deepEqual(calls, [
    [
      'file',
      {
        eventId: 'preview-file-002',
        file: sampleDataset.file,
        searchColumns: ['이름', '학번'],
        displayColumns: null,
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

  assert.equal(getSuccessToastMessage({ isTitleChanged: true, isFileChanged: false }), '페이지 이름이 수정되었습니다!')
  assert.equal(getSuccessToastMessage({ isTitleChanged: false, isFileChanged: true }), '파일이 변경되었습니다!')
  assert.equal(getSuccessToastMessage({ isTitleChanged: true, isFileChanged: true }), '페이지가 수정되었습니다!')

  assert.match(getRefreshToastMessage({ isTitleSaved: true }), /이미 반영되어 있어요/)
  assert.match(getRefreshToastMessage({ isTitleSaved: false }), /다시 저장해 주세요/)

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
