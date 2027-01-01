// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OFFLINE_MESSAGE } from '../../../apis/requestTimeout.js'
import { omitSearchPlaceholders, toSearchPlaceholders } from '../../../utils/searchPlaceholders.js'
import { EMPTY_SHEET_SOURCE, findTabsError } from '../../../utils/sheetSource.js'
import {
  applySavedSheet,
  applySyncedSheet,
  getColumnNotice,
  getConfirmCopy,
  getDroppedDisplayNotice,
  getSheetEditPlan,
  getSheetEditState,
  getSheetWorkCopy,
  getSourceNotice,
  isSelectionSaved,
  keepNewerEvent,
  keepSelection,
  openSheetSource,
  readConnectedSheet,
  shouldDismissSaveResult,
  toColumnSelection,
  toSavedPlaceholders,
  toSheetSubmitError,
} from './sheetEventEdit.js'

const EVENT = {
  id: '812345678901234567',
  eventTitle: '학생회비 납부 여부 조회',
  eventType: 'FILE',
  isActive: true,
  count: 248,
  searchColumns: ['이름', '학번'],
  displayColumns: ['납부 여부', '납부일'],
  searchPlaceholders: { 학번: '예) 24' },
  fileName: '2026-2 학생회비 납부 명단',
  sheetSpreadsheetId: 'sheet-a',
  sheetTabId: 0,
  sheetTabName: '납부 확인',
  sheetSyncedAt: '2026-12-24T18:05:12',
  sheetSyncCooldownUntil: null,
}
const TABS = [
  { sheetId: 0, title: '납부 확인' },
  { sheetId: 1, title: '환불 요청' },
]
const DATASET = {
  headers: ['이름', '학번', '전화번호', '납부 여부', '납부일'],
  rows: [['조성찬', '24', '010-1234-5678', '납부', '12.03']],
  rowCount: 1,
}
const SELECTION = {
  searchColumns: ['이름', '학번'],
  displayColumns: ['납부 여부', '납부일'],
  // 고친 예시만 담는다. 고치지 않았으면 비어 있다.
  placeholders: {},
}
// 지금 연결된 시트와 탭을 읽은 상태
const pick = (patch) => ({
  ...EMPTY_SHEET_SOURCE,
  spreadsheetId: 'sheet-a',
  spreadsheetName: EVENT.fileName,
  tabs: TABS,
  tab: TABS[0],
  dataset: DATASET,
  ...patch,
})
const OTHER_SHEET = {
  spreadsheetId: 'sheet-b',
  spreadsheetName: '2026-2 학생회비 납부 명단 최종본',
}

test('시트나_탭을_바꾸면_확인_창을_띄운다', () => {
  const otherTab = getSheetEditPlan({
    event: EVENT,
    picked: pick({ tab: TABS[1] }),
    selection: SELECTION,
  })
  assert.equal(otherTab.isChanged, true)
  assert.equal(otherTab.requiresConfirm, true)

  // 다른 시트의 탭 번호가 지금 탭과 같아도 바꾼 것이다.
  const otherSheet = getSheetEditPlan({
    event: EVENT,
    picked: pick(OTHER_SHEET),
    selection: SELECTION,
  })
  assert.equal(otherSheet.isChanged, true)
  assert.equal(otherSheet.requiresConfirm, true)
})

test('항목만_바꾸면_띄우지_않는다', () => {
  for (const selection of [
    { ...SELECTION, searchColumns: ['이름', '전화번호'] },
    { ...SELECTION, displayColumns: [] },
    // 조회 화면의 입력칸 순서도 고른 순서를 따른다.
    { ...SELECTION, searchColumns: ['학번', '이름'] },
  ]) {
    const plan = getSheetEditPlan({ event: EVENT, picked: pick(), selection })
    assert.equal(plan.isChanged, true)
    assert.equal(plan.requiresConfirm, false)
    assert.equal(plan.payload.sheetId, 0)
  }
})

test('바뀐_것이_없으면_저장할_수_없다', () => {
  const NOTHING = { isChanged: false, requiresConfirm: false, payload: null }
  // 다시 고르지 않는 평소 화면
  assert.deepEqual(getSheetEditPlan({ event: EVENT, picked: null, selection: SELECTION }), NOTHING)
  assert.deepEqual(
    getSheetEditPlan({ event: EVENT, picked: pick(), selection: SELECTION }),
    NOTHING,
  )
  // 예시만 고쳤으면 명단을 다시 읽지 않고 예시만 따로 저장한다.
  assert.deepEqual(
    getSheetEditPlan({
      event: EVENT,
      picked: pick(),
      selection: { ...SELECTION, placeholders: { 학번: '숫자만' } },
    }),
    NOTHING,
  )
  // 저장된 탭이 시트에 없어 아직 고르지 않은 때
  const noTab = pick({ tabs: [TABS[1]], tab: null, dataset: null })
  assert.deepEqual(getSheetEditPlan({ event: EVENT, picked: noTab, selection: SELECTION }), NOTHING)
})

test('저장_요청에_고른_값을_담는다', () => {
  const { payload } = getSheetEditPlan({
    event: EVENT,
    picked: pick({ ...OTHER_SHEET, tab: TABS[1] }),
    selection: {
      searchColumns: ['이름', '전화번호'],
      displayColumns: ['납부 여부'],
      // 이제 고르지 않은 항목의 예시와 빈 예시는 보내지 않는다. 보내면 서버가 거절한다.
      placeholders: { 학번: '예) 24', 이름: ' ', 전화번호: ' 숫자만 ' },
    },
  })
  assert.deepEqual(payload, {
    spreadsheetId: 'sheet-b',
    sheetId: 1,
    searchColumns: ['이름', '전화번호'],
    displayColumns: ['납부 여부'],
    searchPlaceholders: { 전화번호: '숫자만' },
  })
  // 예시를 모두 지웠으면 빈 객체를 보낸다. 보내지 않으면 서버가 저장된 예시를 남긴다.
  const cleared = getSheetEditPlan({
    event: EVENT,
    picked: pick(OTHER_SHEET),
    selection: { ...SELECTION, placeholders: { 학번: '' } },
  })
  assert.deepEqual(cleared.payload.searchPlaceholders, {})

  // 표시 항목을 고르지 않았으면 만들기와 같이 null 이다.
  const noDisplay = getSheetEditPlan({
    event: EVENT,
    picked: pick(),
    selection: { ...SELECTION, displayColumns: [] },
  })
  assert.equal(noDisplay.payload.displayColumns, null)
  // 고치지 않은 예시도 함께 보내야 남는다.
  assert.deepEqual(noDisplay.payload.searchPlaceholders, EVENT.searchPlaceholders)
})

test('명단을_읽기_전에는_바꾼_것은_알지만_보낼_것이_없다', () => {
  const picked = pick({ ...OTHER_SHEET, tab: null, dataset: null })
  const plan = getSheetEditPlan({ event: EVENT, picked, selection: SELECTION })
  assert.deepEqual(plan, { isChanged: true, requiresConfirm: true, payload: null })
})

test('다시_고르기는_연결된_시트와_탭에서_시작한다', () => {
  assert.deepEqual(openSheetSource(EVENT), {
    ...EMPTY_SHEET_SOURCE,
    spreadsheetId: 'sheet-a',
    spreadsheetName: '2026-2 학생회비 납부 명단',
    tab: { sheetId: 0, title: '납부 확인' },
    status: 'tabs',
  })
  // 위 카드에서 고치고 저장하지 않은 예시도 이어서 고친다.
  assert.deepEqual(toColumnSelection(EVENT, { placeholderDraft: { 학번: '숫자만' } }), {
    dataset: null,
    searchValue: ['이름', '학번', '선택'],
    displayValue: ['납부 여부', '납부일'],
    placeholders: { 학번: '숫자만' },
  })
})

test('명단이_바뀌면_같은_이름의_항목만_남긴다', () => {
  const saved = toColumnSelection(EVENT, { placeholderDraft: { 학번: '숫자만' } })
  // 명단을 읽기 전에는 그대로 둔다.
  assert.equal(keepSelection(saved, null), saved)

  const other = { headers: ['이름', '학번 8자리', '납부 여부', '입금일'] }
  const kept = keepSelection(saved, other)
  assert.deepEqual(kept, {
    dataset: other,
    searchValue: ['이름', '선택', '선택'],
    displayValue: ['납부 여부'],
    // 예시는 빠진 항목의 것도 남겨, 원래 탭으로 돌아와 다시 고르면 그대로 보인다.
    placeholders: { 학번: '숫자만' },
  })
  // 같은 명단에서는 고르던 자리까지 그대로 둔다.
  const edited = { ...kept, searchValue: ['선택', '학번 8자리', '선택'] }
  assert.equal(keepSelection(edited, other), edited)
})

const getState = (patch) =>
  getSheetEditState({
    event: EVENT,
    picked: pick(),
    selection: keepSelection(toColumnSelection(EVENT), DATASET),
    canSave: true,
    isSyncing: false,
    ...patch,
  })
const OTHER_TAB = { picked: pick({ tab: TABS[1] }) }

test('고른_것이_온전할_때만_저장할_수_있다', () => {
  assert.equal(getState().canSubmit, false)
  assert.equal(getState(OTHER_TAB).canSubmit, true)
  assert.equal(getState({ picked: pick({ ...OTHER_SHEET, dataset: null }) }).canSubmit, false)
  // 읽는 중이거나 구글 파일 선택 창이 떠 있을 때
  assert.equal(getState({ picked: pick({ tab: TABS[1], status: 'rows' }) }).canSubmit, false)
  assert.equal(getState({ picked: pick({ tab: TABS[1], isPicking: true }) }).canSubmit, false)

  const oneSearch = {
    ...toColumnSelection(EVENT),
    dataset: DATASET,
    searchValue: ['이름', '선택', '선택'],
    displayValue: [],
  }
  const short = getState({ selection: oneSearch })
  assert.equal(short.canSubmit, false)
  assert.equal(short.submitHint, '조회에 사용할 정보를 2개 이상 선택해주세요.')
  // 탭을 고르기 전에는 고를 항목이 없으므로 알리지 않는다.
  const noTab = pick({ ...OTHER_SHEET, tab: null, dataset: null })
  assert.equal(getState({ picked: noTab, selection: oneSearch }).submitHint, null)
})

test('반영_중이거나_결과를_모르면_시트를_저장할_수_없다', () => {
  assert.equal(getState({ ...OTHER_TAB, canSave: false }).canSubmit, false)
  assert.equal(getState({ ...OTHER_TAB, canSave: false, isSyncing: true }).canSubmit, false)

  // 이름만 바꾸는 저장은 반영하는 동안에만 막는다.
  const title = { picked: null, editedTitle: '새 이름' }
  assert.equal(getState({ ...title, canSave: false }).canSubmit, true)
  assert.equal(getState({ ...title, canSave: false, isSyncing: true }).canSubmit, false)
})

test('바로_반영된다는_안내는_시트와_탭이_그대로일_때만_보인다', () => {
  const guide = '저장하면 시트 내용이 바로 반영돼요.'
  assert.equal(getState().submitHint, guide)
  assert.equal(getState(OTHER_TAB).submitHint, null)
  assert.equal(getState({ picked: null }).submitHint, null)
  assert.equal(getState({ picked: pick({ dataset: null, status: 'rows' }) }).submitHint, null)
  // 이름만 저장하면 시트를 다시 읽지 않는다.
  assert.equal(getState({ editedTitle: '새 이름' }).submitHint, null)
  assert.equal(
    getState({ isEditingTitle: true, titleInput: ' ' }).submitHint,
    '페이지 이름을 입력해주세요.',
  )
})

// 다시 고르는 칸에서 예시를 고친 상태
const withPlaceholders = (placeholderDraft) => ({
  selection: keepSelection(toColumnSelection(EVENT, { placeholderDraft }), DATASET),
})

test('입력_예시만_고쳐도_저장할_수_있고_시트는_다시_읽지_않는다', () => {
  // 다시 고르지 않는 평소 화면. 위 카드에서 고친다.
  const card = getState({ picked: null, placeholderInputs: { 이름: '예) 김리스트' } })
  assert.equal(card.isPlaceholdersChanged, true)
  assert.equal(card.canSubmit, true)
  assert.equal(card.hasChanges, true)
  assert.equal(card.payload, null)

  // 같은 시트와 항목을 다시 고르면서 예시만 고쳤다.
  const relink = getState(withPlaceholders({ 학번: '숫자만' }))
  assert.equal(relink.isPlaceholdersChanged, true)
  assert.equal(relink.isChanged, false)
  assert.equal(relink.payload, null)
  assert.equal(relink.canSubmit, true)
  assert.equal(relink.requiresConfirm, false)
  assert.equal(relink.submitHint, null)
  // 반영의 결과를 모르는 동안에도 이름처럼 저장할 수 있다.
  assert.equal(getState({ ...withPlaceholders({ 학번: '' }), canSave: false }).canSubmit, true)
})

test('시트와_예시를_함께_바꾸면_예시는_시트_저장에_함께_간다', () => {
  const state = getState({ ...OTHER_TAB, ...withPlaceholders({ 학번: '숫자만' }) })
  assert.equal(state.isPlaceholdersChanged, false)
  assert.equal(state.canSubmit, true)
  assert.deepEqual(state.payload.searchPlaceholders, { 학번: '숫자만' })
})

test('다시_고르는_동안_다른_곳에서_고친_예시는_되돌리지_않고_고친_항목만_덮어_쓴다', () => {
  // 위 카드에서 이름의 예시를 고치던 중에 다시 고르기를 열었다.
  const card = getState({ picked: null, placeholderInputs: { 이름: '예) 김리스트' } })
  const selection = keepSelection(toColumnSelection(EVENT, card), DATASET)
  const nextEvent = { ...EVENT, searchPlaceholders: { 학번: '다른 탭에서 고침' } }
  const expected = { 이름: '예) 김리스트', 학번: '다른 탭에서 고침' }

  // 예시만 따로 저장할 때
  const same = getState({ event: nextEvent, selection })
  assert.deepEqual(same.effectivePlaceholders, expected)
  // 시트 저장에 함께 보낼 때
  const other = getState({ ...OTHER_TAB, event: nextEvent, selection })
  assert.deepEqual(other.payload.searchPlaceholders, expected)

  // 아무 예시도 고치지 않았으면 저장할 것이 없다.
  const untouched = keepSelection(toColumnSelection(EVENT, getState({ picked: null })), DATASET)
  assert.equal(getState({ event: nextEvent, selection: untouched }).isPlaceholdersChanged, false)
})

test('다시_고르는_동안_지운_예시는_최신_정보를_불러와도_되살아나지_않는다', () => {
  const nextEvent = { ...EVENT, searchPlaceholders: { 학번: '다른 탭에서 고침' } }
  const removed = { event: nextEvent, ...withPlaceholders({ 학번: '' }) }
  const same = getState(removed)
  assert.equal(same.isPlaceholdersChanged, true)
  assert.deepEqual(toSearchPlaceholders(EVENT.searchColumns, same.effectivePlaceholders), {})
  assert.deepEqual(getState({ ...OTHER_TAB, ...removed }).payload.searchPlaceholders, {})
})

test('저장된_것을_확인해도_고르지_않은_항목에_적어_둔_예시는_남는다', () => {
  // 전화번호를 골라 예시를 적었다가 뺐고, 이름의 예시만 저장한 답이 끊겼다.
  const { selection } = withPlaceholders({ 이름: '예) 김리스트', 전화번호: '숫자만' })
  const saved = { ...EVENT, searchPlaceholders: { 이름: '예) 김리스트', 학번: '예) 24' } }
  const kept = {
    ...selection,
    placeholders: omitSearchPlaceholders(saved.searchColumns, selection.placeholders),
  }
  assert.equal(getState({ event: saved, selection: kept }).isPlaceholdersChanged, false)

  const withPhone = { ...kept, searchValue: ['이름', '학번', '전화번호'] }
  assert.deepEqual(getState({ event: saved, selection: withPhone }).payload.searchPlaceholders, {
    이름: '예) 김리스트',
    학번: '예) 24',
    전화번호: '숫자만',
  })
  // 저장된 이름의 예시를 그 뒤에 다른 곳에서 고쳤으면 그것을 따른다.
  const later = { ...saved, searchPlaceholders: { 이름: '또 고침', 학번: '예) 24' } }
  assert.deepEqual(getState({ event: later, selection: withPhone }).payload.searchPlaceholders, {
    이름: '또 고침',
    학번: '예) 24',
    전화번호: '숫자만',
  })
})

test('이름이나_시트를_고치던_중이면_떠날_때_묻는다', () => {
  assert.equal(getState().hasChanges, false)
  assert.equal(getState({ editedTitle: '새 이름' }).hasChanges, true)
  assert.equal(getState(OTHER_TAB).hasChanges, true)
  // 시트만 고르고 탭은 아직 고르지 않았을 때
  const noTab = pick({ ...OTHER_SHEET, tab: null, dataset: null })
  assert.equal(getState({ picked: noTab }).hasChanges, true)
})

test('연결된_시트를_쓸_수_없는_까닭을_알린다', () => {
  const noTab = pick({ tabs: [TABS[1]], tab: null, dataset: null })
  assert.deepEqual(getSourceNotice(EVENT, noTab), {
    title: '‘납부 확인’ 탭이 시트에 없어요',
    description: '지금 시트에 있는 탭 중에서 다시 골라주세요.',
  })
  const notFound = pick({
    tabs: [],
    tab: null,
    dataset: null,
    error: { kind: 'notFound', message: '' },
  })
  assert.equal(getSourceNotice(EVENT, notFound).title, '시트를 열 수 없어요')

  // 탭을 골랐거나, 목록을 읽는 중이거나, 저장된 탭이 목록에 있거나, 다른 시트일 때는 알리지 않는다.
  assert.equal(getSourceNotice(EVENT, pick()), null)
  assert.equal(getSourceNotice(EVENT, openSheetSource(EVENT)), null)
  assert.equal(getSourceNotice(EVENT, pick({ tab: null })), null)
  assert.equal(getSourceNotice(EVENT, { ...noTab, ...OTHER_SHEET }), null)
  assert.equal(getSourceNotice(EVENT, { ...notFound, ...OTHER_SHEET }), null)
})

test('저장된_항목이_연결된_탭에_없으면_알린다', () => {
  const renamed = { ...DATASET, headers: ['이름', '학번', '전화번호', '납부 확인', '납부일'] }
  assert.deepEqual(getColumnNotice(EVENT, pick({ dataset: renamed })), {
    title: '‘납부 여부’ 항목이 시트에 없어요',
    description: '지금 시트에 있는 항목으로 다시 골라주세요. 저장하면 바로 반영돼요.',
  })
  const several = { ...DATASET, headers: ['이름', '연락처'] }
  assert.equal(
    getColumnNotice(EVENT, pick({ dataset: several })).title,
    '‘학번’, ‘납부 여부’, ‘납부일’ 항목이 시트에 없어요',
  )

  assert.equal(getColumnNotice(EVENT, pick()), null)
  assert.equal(getColumnNotice(EVENT, pick({ dataset: null })), null)
  // 다른 탭이나 다른 시트에 없는 것은 고른 것에서 빼기만 한다.
  assert.equal(getColumnNotice(EVENT, pick({ tab: TABS[1], dataset: renamed })), null)
  assert.equal(getColumnNotice(EVENT, pick({ ...OTHER_SHEET, dataset: renamed })), null)
})

// EVENT 의 표시 항목(납부 여부, 납부일) 가운데 빠지는 것이 있는 명단
const WITHOUT_DATE = { ...DATASET, headers: ['이름', '학번', '전화번호', '납부 여부'] }
const WITHOUT_DISPLAY = { ...DATASET, headers: ['이름', '학번', '전화번호'] }

test('새_탭이나_시트에_없어_빠진_표시_항목을_알린다', () => {
  const tab = (dataset) => getDroppedDisplayNotice(EVENT, pick({ tab: TABS[1], dataset }))
  const sheet = (dataset) => getDroppedDisplayNotice(EVENT, pick({ ...OTHER_SHEET, dataset }))

  assert.equal(tab(WITHOUT_DATE), '새 탭에 ‘납부일’ 항목이 없어 표시 항목에서 빠졌어요.')
  assert.equal(
    tab(WITHOUT_DISPLAY),
    '새 탭에 ‘납부 여부’, ‘납부일’ 항목이 없어 표시 항목에서 빠졌어요.',
  )
  // 다른 시트면 탭 번호가 같아도 시트가 바뀐 것이다.
  assert.equal(sheet(WITHOUT_DATE), '새 시트에 ‘납부일’ 항목이 없어 표시 항목에서 빠졌어요.')
  assert.equal(
    sheet(WITHOUT_DISPLAY),
    '새 시트에 ‘납부 여부’, ‘납부일’ 항목이 없어 표시 항목에서 빠졌어요.',
  )

  assert.equal(tab(DATASET), null)
  // 조회 항목이 빠진 것은 드롭다운이 비어 보이고 저장도 막힌다.
  assert.equal(tab({ ...DATASET, headers: ['이름', '납부 여부', '납부일'] }), null)
  // 명단을 읽기 전에는 무엇이 빠지는지 모른다.
  assert.equal(getDroppedDisplayNotice(EVENT, pick({ tab: TABS[1], dataset: null })), null)
})

test('연결된_탭에서_없어진_항목은_한_곳에서만_알린다', () => {
  // 탭과 시트가 그대로면 getColumnNotice 가 알린다.
  const same = pick({ dataset: WITHOUT_DATE })
  assert.equal(getDroppedDisplayNotice(EVENT, same), null)
  assert.ok(getColumnNotice(EVENT, same))

  const other = pick({ tab: TABS[1], dataset: WITHOUT_DATE })
  assert.ok(getDroppedDisplayNotice(EVENT, other))
  assert.equal(getColumnNotice(EVENT, other), null)
})

test('확인_창은_빠지는_표시_항목이_있을_때만_요약_상자를_둔다', () => {
  const getSummary = (patch, isTitleChanged = false) =>
    getConfirmCopy({ event: EVENT, picked: pick(patch), isTitleChanged }).summaryItems

  assert.deepEqual(getSummary({ tab: TABS[1], dataset: WITHOUT_DATE }), [
    { label: '빠지는 항목', value: '납부일' },
  ])
  const several = [{ label: '빠지는 항목', value: '납부 여부, 납부일' }]
  assert.deepEqual(getSummary({ ...OTHER_SHEET, dataset: WITHOUT_DISPLAY }), several)
  // 이름을 함께 바꿔 제목과 버튼이 달라져도 알린다.
  assert.deepEqual(getSummary({ ...OTHER_SHEET, dataset: WITHOUT_DISPLAY }, true), several)

  assert.equal(getSummary({ tab: TABS[1] }), undefined)
  assert.equal(getSummary(OTHER_SHEET, true), undefined)
})

const toText = (message) => message.map(({ text }) => text).join('')
const toNames = (message) => message.filter(({ isName }) => isName).map(({ text }) => text)

test('확인_창의_문구는_무엇을_바꾸는지에_따라_다르다', () => {
  const sheet = getConfirmCopy({ event: EVENT, picked: pick(OTHER_SHEET), isTitleChanged: false })
  assert.equal(sheet.title, '시트를 변경할까요?')
  assert.equal(
    toText(sheet.message),
    '‘2026-2 학생회비 납부 명단 최종본’의 ‘납부 확인’ 탭으로 기존 명단 전체가 교체됩니다. 페이지 ID와 조회 링크는 유지됩니다.',
  )
  assert.deepEqual(toNames(sheet.message), ['2026-2 학생회비 납부 명단 최종본', '납부 확인'])
  assert.deepEqual([sheet.cancel, sheet.confirm], ['취소', '변경'])

  const tab = getConfirmCopy({ event: EVENT, ...OTHER_TAB, isTitleChanged: false })
  assert.equal(tab.title, '탭을 변경할까요?')
  assert.equal(
    toText(tab.message),
    '‘환불 요청’ 탭으로 기존 명단 전체가 교체됩니다. 페이지 ID와 조회 링크는 유지됩니다.',
  )
  assert.deepEqual([tab.cancel, tab.confirm], ['취소', '변경'])

  const withTitle = getConfirmCopy({ event: EVENT, ...OTHER_TAB, isTitleChanged: true })
  assert.equal(withTitle.title, '변경 사항을 저장할까요?')
  assert.equal(
    toText(withTitle.message),
    '페이지 이름 변경과 함께 ‘환불 요청’ 탭으로 기존 명단 전체가 교체됩니다. 페이지 ID와 조회 링크는 유지됩니다.',
  )
  assert.deepEqual(toNames(withTitle.message), ['환불 요청'])
  assert.deepEqual([withTitle.cancel, withTitle.confirm], ['취소', '저장'])
})

test('확인_창의_이름에_따옴표가_있거나_시트와_탭의_이름이_같아도_굵게_보일_곳을_찾는다', () => {
  const picked = pick({ spreadsheetName: '‘26 명단’', spreadsheetId: 'sheet-b' })
  const same = { ...picked, tab: { sheetId: 1, title: '‘26 명단’' } }
  const { message } = getConfirmCopy({ event: EVENT, picked: same, isTitleChanged: false })
  assert.deepEqual(toNames(message), ['‘26 명단’', '‘26 명단’'])
  assert.ok(toText(message).startsWith('‘‘26 명단’’의 ‘‘26 명단’’ 탭으로'))
})

test('저장하는_동안의_문구는_시트만_바꿀_때_반영_중과_같다', () => {
  const names = { eventTitle: '옛 이름', targetTitle: '새 이름' }
  assert.deepEqual(getSheetWorkCopy({ isSheetSaved: true, isTitleChanged: false, ...names }), {
    message: '시트 내용을 반영하고 있어요',
    detail: '옛 이름',
  })
  assert.deepEqual(getSheetWorkCopy({ isSheetSaved: true, isTitleChanged: true, ...names }), {
    message: '변경 사항을 저장하고 있어요',
    detail: '새 이름',
  })
  assert.deepEqual(getSheetWorkCopy({ isSheetSaved: false, isTitleChanged: true, ...names }), {
    message: '페이지 이름을 바꾸고 있어요',
    detail: '새 이름',
  })
  const onlyPlaceholders = { isSheetSaved: false, isTitleChanged: false, isPlaceholdersChanged: true }
  assert.deepEqual(getSheetWorkCopy({ ...onlyPlaceholders, ...names }), {
    message: '입력 예시를 저장하고 있어요',
    detail: '옛 이름',
  })
})

test('저장에_성공하면_연결과_항목과_반영_결과를_함께_옮긴다', () => {
  const sheet = {
    count: 131,
    fileName: OTHER_SHEET.spreadsheetName,
    sheetTabName: '1차 납부',
    sheetSyncedAt: '2026-12-28T14:20:12',
  }
  const payload = {
    spreadsheetId: 'sheet-b',
    sheetId: 7,
    searchColumns: ['이름', '학번 8자리'],
    displayColumns: null,
    searchPlaceholders: { '학번 8자리': '숫자만' },
  }
  // 저장한 뒤의 잠금은 sheetSyncStore 가 새로 건다. 상세를 읽을 때의 잠금은 남기지 않는다.
  const saved = applySavedSheet({ ...EVENT, sheetSyncCooldownUntil: 1 }, payload, sheet)
  assert.deepEqual(saved, {
    ...EVENT,
    ...sheet,
    sheetSpreadsheetId: 'sheet-b',
    sheetTabId: 7,
    searchColumns: ['이름', '학번 8자리'],
    displayColumns: [],
    searchPlaceholders: { '학번 8자리': '숫자만' },
  })
})

test('답을_받지_못한_저장이_서버에_되어_있는지_예시까지_견준다', () => {
  const isSaved = (nextEvent, selection) =>
    isSelectionSaved({
      nextEvent: { ...EVENT, sheetTabId: 1, ...nextEvent },
      ...OTHER_TAB,
      selection: { ...SELECTION, ...selection },
    })
  assert.equal(isSaved(), true)
  assert.equal(isSaved({ sheetTabId: 0 }), false)
  // 답을 기다리는 사이에 예시를 더 고쳤다.
  assert.equal(isSaved({}, { placeholders: { 학번: '숫자만' } }), false)
  assert.equal(
    isSaved({ searchPlaceholders: { 학번: '숫자만' } }, { placeholders: { 학번: '숫자만' } }),
    true,
  )
  // 지운 예시는 서버에서도 없어야 저장된 것이다.
  assert.equal(isSaved({}, { placeholders: { 학번: '' } }), false)
  assert.equal(isSaved({ searchPlaceholders: {} }, { placeholders: { 학번: '' } }), true)
  // 고치지 않은 항목이 다른 곳에서 바뀌었어도 이번에 저장한 것은 되어 있다.
  assert.equal(
    isSaved(
      { searchPlaceholders: { 이름: '예) 김리스트', 학번: '다른 탭에서 고침' } },
      { placeholders: { 이름: '예) 김리스트' } },
    ),
    true,
  )
  // 고르지 않은 항목에 남은 예시는 보내지 않았으므로 견주지 않는다.
  assert.equal(isSaved({}, { placeholders: { 납부일: '예' } }), true)
})

test('권한_화면에서_돌아오면_글자로_된_예시만_되살린다', () => {
  assert.deepEqual(toSavedPlaceholders({ 학번: '숫자만', 이름: '' }), { 학번: '숫자만', 이름: '' })
  assert.deepEqual(toSavedPlaceholders({ 학번: 24, 이름: null, 소속: '예' }), { 소속: '예' })
  for (const value of [undefined, null, '학번', ['학번'], 3]) {
    assert.deepEqual(toSavedPlaceholders(value), {}, String(value))
  }
})

test('반영_결과를_옮길_때_연결은_항목과_함께_다시_읽을_때까지_둔다', () => {
  const synced = {
    count: 131,
    fileName: OTHER_SHEET.spreadsheetName,
    sheetTabName: '1차 납부',
    sheetSyncedAt: '2026-12-28T14:20:12',
  }
  assert.deepEqual(applySyncedSheet({ ...EVENT, sheetSyncCooldownUntil: 1 }, synced), {
    ...EVENT,
    ...synced,
  })
  // 반영 시각을 확인해 안 결과에는 새 연결이 있다. 새 탭을 옛 항목과 견주면 없는 항목으로 보인다.
  assert.deepEqual(
    applySyncedSheet(EVENT, { ...synced, sheetSpreadsheetId: 'sheet-b', sheetTabId: 7 }),
    { ...EVENT, ...synced },
  )
})

test('시트는_저장되고_서버가_이름을_거절하면_시트는_바뀌었다고_알린다', () => {
  const rejected = {
    isAxiosError: true,
    response: { status: 500, data: { error: { errorMessage: '서버 내부 오류입니다.' } } },
  }
  assert.deepEqual(toSheetSubmitError(rejected, { isSheetSaved: true }), {
    needsRefresh: false,
    message: '시트는 변경되었지만 페이지 이름 수정에 실패했습니다. (서버 내부 오류입니다.)',
  })
  // 서버의 문구가 없는 답과, 보내기 전에 막혀 결과를 아는 오류
  for (const err of [{ isAxiosError: true, response: { status: 400 } }, new Error('중복 요청')]) {
    assert.deepEqual(toSheetSubmitError(err, { isSheetSaved: true }), {
      needsRefresh: false,
      message: '시트는 변경되었지만 페이지 이름 수정에 실패했습니다. 다시 저장해 주세요.',
    })
  }
  // 이름만 저장했을 때는 파일 상세정보와 같다.
  assert.equal(
    toSheetSubmitError(rejected, { isSheetSaved: false }).message,
    '서버 내부 오류입니다.',
  )
})

test('시트는_저장되고_이름의_답이_없으면_실패로_단정하지_않는다', () => {
  const unanswered = [
    { isAxiosError: true, code: 'ERR_NETWORK' },
    { isAxiosError: true, code: 'ECONNABORTED' },
    // Nginx 가 끊은 것이라 서버는 하던 일을 계속한다.
    { isAxiosError: true, response: { status: 504 } },
  ]
  for (const err of unanswered) {
    assert.deepEqual(toSheetSubmitError(err, { isSheetSaved: true }), {
      needsRefresh: true,
      message:
        '시트는 변경되었지만 페이지 이름이 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.',
    })
  }
  // 이름만 저장했을 때는 파일 상세정보와 같다.
  for (const err of unanswered) {
    assert.deepEqual(toSheetSubmitError(err, { isSheetSaved: false }), {
      needsRefresh: true,
      message:
        '서버 응답을 받지 못해 이름이 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.',
    })
  }
})

test('이름을_보낼_때_오프라인이었으면_연결을_확인하게_한다', () => {
  const offline = {
    isAxiosError: true,
    code: 'ERR_NETWORK',
    config: { _sentOffline: true, _failedAfterMs: 10 },
  }
  assert.deepEqual(toSheetSubmitError(offline, { isSheetSaved: true }), {
    needsRefresh: false,
    message: `시트는 변경되었지만 페이지 이름 수정에 실패했습니다. (${OFFLINE_MESSAGE})`,
  })
  assert.deepEqual(toSheetSubmitError(offline, { isSheetSaved: false }), {
    needsRefresh: false,
    message: OFFLINE_MESSAGE,
  })
})

test('다시_고른_시트를_저장하지_못했을_때만_떠나면서_안내를_닫는다', () => {
  const failed = { isRelinking: true, isSaveResult: true, isConflict: false }
  const kept = {
    '저장에 성공했거나 다시 고르기를 그만둠': { isRelinking: false },
    '저장하기 전부터 있던 안내이거나 시각만 바뀐 것을 본 결과': { isSaveResult: false },
    '다른 반영이 먼저 끝남': { isConflict: true },
  }
  assert.equal(shouldDismissSaveResult(failed), true)
  for (const [scene, patch] of Object.entries(kept)) {
    assert.equal(shouldDismissSaveResult({ ...failed, ...patch }), false, scene)
  }
})

test('먼저_보낸_읽기가_늦게_와도_새_반영을_덮지_않는다', () => {
  const synced = { ...EVENT, count: 250, sheetSyncedAt: '2026-12-28T14:20:12.5' }
  assert.equal(keepNewerEvent(synced, EVENT), synced)
  assert.equal(keepNewerEvent(EVENT, synced), synced)
  // 시각이 같으면 이름처럼 다른 값이 바뀌었을 수 있어 새로 읽은 것을 쓴다.
  const renamed = { ...EVENT, eventTitle: '새 이름' }
  assert.equal(keepNewerEvent(EVENT, renamed), renamed)
})

// 읽기의 답을 하나씩 돌려주며 화면의 상태가 어떻게 바뀌는지 본다.
const startReading = () => {
  const view = { picked: openSheetSource(EVENT) }
  const requests = []
  const request = (...args) =>
    new Promise((resolve) =>
      requests.push({
        args,
        answer: async (value) => {
          resolve(value)
          await new Promise((next) => setTimeout(next))
        },
      }),
    )
  readConnectedSheet({
    event: EVENT,
    readTabs: request,
    readRows: request,
    getPicked: () => view.picked,
    setPicked: (update) => {
      view.picked = update(view.picked)
    },
  })
  return { view, requests }
}
const READ_TABS = { tabs: [{ sheetId: 0, title: '납부 확인 (12월)' }, TABS[1]], error: null }

test('연결된_시트의_탭_목록을_읽고_저장된_탭의_명단을_읽는다', async () => {
  const { view, requests } = startReading()
  assert.deepEqual(requests[0].args, ['sheet-a'])
  await requests[0].answer(READ_TABS)
  // 탭 이름을 바꿨으면 지금 이름을 보인다.
  assert.equal(view.picked.tab.title, '납부 확인 (12월)')
  assert.equal(view.picked.status, 'rows')
  assert.deepEqual(requests[1].args, ['sheet-a', READ_TABS.tabs[0]])

  await requests[1].answer({ dataset: DATASET, error: null })
  assert.equal(view.picked.status, 'idle')
  assert.equal(view.picked.dataset, DATASET)
})

test('저장된_탭이_없거나_시트를_열_수_없으면_명단을_읽지_않는다', async () => {
  const missing = startReading()
  await missing.requests[0].answer({ tabs: [TABS[1]], error: null })
  assert.equal(missing.requests.length, 1)
  assert.deepEqual(
    [missing.view.picked.status, missing.view.picked.tab, missing.view.picked.error],
    ['idle', null, null],
  )
  assert.ok(getSourceNotice(EVENT, missing.view.picked))

  const error = { kind: 'notFound', message: '시트를 읽을 수 없습니다.' }
  const failed = startReading()
  await failed.requests[0].answer({ tabs: [], error })
  assert.equal(failed.requests.length, 1)
  assert.deepEqual([failed.view.picked.status, failed.view.picked.error], ['idle', error])
  // 시트 이름은 그대로 보인다.
  assert.equal(failed.view.picked.spreadsheetName, EVENT.fileName)
})

test('연결된_시트의_탭을_모두_숨겼으면_명단을_읽지_않고_까닭을_남긴다', async () => {
  const { view, requests } = startReading()
  const error = findTabsError([])
  await requests[0].answer({ tabs: [], error })
  assert.equal(requests.length, 1)
  assert.deepEqual(
    [view.picked.status, view.picked.tab, view.picked.error],
    ['idle', null, error],
  )
  // 시트 칸이 이 오류를 보여 주므로 탭이 없어졌다는 안내를 겹쳐 두지 않는다.
  assert.equal(getSourceNotice(EVENT, view.picked), null)
})

test('읽는_사이에_탭이_없어지면_목록에서_뺀다', async () => {
  const { view, requests } = startReading()
  await requests[0].answer(READ_TABS)
  await requests[1].answer({ dataset: null, error: { kind: 'tabMissing', message: '' } })
  assert.equal(view.picked.tab, null)
  assert.deepEqual(view.picked.tabs, [TABS[1]])
})

test('읽는_사이에_다른_것을_골랐거나_그만두면_늦게_온_답을_버린다', async () => {
  const canceled = startReading()
  canceled.view.picked = null
  await canceled.requests[0].answer(READ_TABS)
  assert.equal(canceled.view.picked, null)
  assert.equal(canceled.requests.length, 1)

  const otherSheet = { ...EMPTY_SHEET_SOURCE, ...OTHER_SHEET, status: 'tabs' }
  const switched = startReading()
  switched.view.picked = otherSheet
  await switched.requests[0].answer(READ_TABS)
  assert.equal(switched.view.picked, otherSheet)
  assert.equal(switched.requests.length, 1)

  const tabClicked = startReading()
  await tabClicked.requests[0].answer(READ_TABS)
  const otherTab = { ...tabClicked.view.picked, tab: TABS[1] }
  tabClicked.view.picked = otherTab
  await tabClicked.requests[1].answer({ dataset: DATASET, error: null })
  assert.equal(tabClicked.view.picked, otherTab)
})

test('읽는_사이에_구글_파일_선택_창을_열어도_읽은_것은_남는다', async () => {
  const { view, requests } = startReading()
  view.picked = { ...view.picked, isPicking: true }
  await requests[0].answer(READ_TABS)
  await requests[1].answer({ dataset: DATASET, error: null })
  assert.equal(view.picked.isPicking, true)
  assert.equal(view.picked.dataset, DATASET)
})
