// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CREATE_TIMEOUT_MESSAGE, OFFLINE_MESSAGE } from '../../../apis/requestTimeout.js'
import { submitFileEvent } from '../../csvCreatePage/utils/fileEventCreate.js'
import { EMPTY_SHEET_SOURCE, findTabsError } from '../../../utils/sheetSource.js'
import {
  getCreateFailurePlace,
  getSheetCreateError,
  getSheetPreviewState,
  getUnreadyMessage,
  setSheetCreateError,
  toSheetCreateRequest,
} from './sheetCreate.js'

const serverError = (status, errorCode, errorMessage = '서버 문구') =>
  Object.assign(new Error(errorMessage), {
    isAxiosError: true,
    response: { status, data: { success: false, error: { errorCode, errorMessage } } },
  })
const noResponse = () =>
  Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' })

const TABS = ['납부 확인', '환불 요청', '회비 사용 내역'].map((title, sheetId) => ({
  sheetId,
  title,
}))
const getPickedSource = () => ({
  ...EMPTY_SHEET_SOURCE,
  spreadsheetId: 'sheet-1',
  spreadsheetName: '2026-2 학생회비 납부 명단',
  tabs: TABS,
  tab: TABS[0],
  dataset: { headers: ['이름', '학번'] },
})

test('생성_요청에_고른_값을_담는다', () => {
  const source = getPickedSource()
  const request = toSheetCreateRequest({
    eventTitle: '학생회비 납부 여부 조회',
    source,
    searchColumns: ['이름', '학번'],
    displayColumns: ['납부 여부'],
    // 골랐다가 다른 항목으로 바꾼 '전화번호'의 예시도 화면은 들고 있다.
    searchPlaceholders: { 학번: '예) 2024123456 ', 전화번호: '하이픈 없이' },
  })
  assert.deepEqual(request, {
    eventTitle: '학생회비 납부 여부 조회',
    spreadsheetId: 'sheet-1',
    sheetId: 0,
    searchColumns: ['이름', '학번'],
    displayColumns: ['납부 여부'],
    searchPlaceholders: { 학번: '예) 2024123456' },
  })
  // 엑셀 만들기처럼 표시 항목을 고르지 않았으면 null 을 보낸다.
  const withoutDisplay = toSheetCreateRequest({
    eventTitle: '',
    source,
    searchColumns: [],
    displayColumns: [],
    searchPlaceholders: {},
  })
  assert.equal(withoutDisplay.displayColumns, null)
  assert.deepEqual(withoutDisplay.searchPlaceholders, {})
})

// 만들기의 오류는 엑셀 만들기와 같은 submitFileEvent 를 거쳐 온다.
const getSubmitError = (send) =>
  submitFileEvent({ send, invalidateCache: () => {} }).then(
    () => assert.fail('실패해야 한다'),
    (error) => error,
  )
const getCreateError = async (send) => getSheetCreateError(await getSubmitError(send), '납부 확인')
const reject = (error) => () => Promise.reject(error)

test('만들기에서_난_시트_오류는_읽을_때와_같은_문구를_쓴다', async () => {
  assert.deepEqual(await getCreateError(reject(serverError(404, 'SHEET-404-TAB'))), {
    kind: 'tabMissing',
    message: '시트에서 ‘납부 확인’ 탭을 찾을 수 없습니다. 탭을 다시 골라 주세요.',
  })
  assert.equal((await getCreateError(reject(serverError(403, 'GOOGLE-403')))).kind, 'permission')
  assert.equal((await getCreateError(reject(serverError(502, 'GOOGLE-400')))).kind, 'reconnect')
  assert.deepEqual(await getCreateError(reject(serverError(400, 'SHEET-400-LARGE'))), {
    kind: 'tooLarge',
    message: '시트가 너무 커서 읽을 수 없어요. (10MB 초과)',
  })
})

test('만들기에서_구글이_답하지_못했으면_다시_시도하게_한다', async () => {
  // 그때 화면에는 '다시 읽기'가 없다. 할 일은 '페이지 생성'을 다시 누르는 것이다.
  assert.deepEqual(await getCreateError(reject(serverError(502, 'GOOGLE-500'))), {
    kind: 'retry',
    message:
      'Google에서 시트를 읽어 오지 못했습니다. 잠시 후 ‘페이지\u00a0생성’을 다시 눌러 주세요.',
  })
})

test('만들기에서_시트_내용이_잘못됐으면_서버_문구를_시트_칸에_남긴다', async () => {
  const message = '시트의 1행에서 ‘학번’ 항목을 찾을 수 없어요.'
  assert.deepEqual(await getCreateError(reject(serverError(400, 'EVENT-400', message))), {
    kind: 'content',
    message,
  })
})

test('만들기에서_난_다른_오류는_엑셀_만들기와_같은_문구를_쓴다', async () => {
  const bareError = Object.assign(new Error('Request failed with status code 500'), {
    isAxiosError: true,
    response: {
      status: 500,
      data: { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' },
    },
  })
  const cases = [
    [reject(serverError(500, 'COMMON-500', '서버 내부 오류입니다.')), '서버 내부 오류입니다.'],
    [reject(bareError), '서버 내부 오류입니다.'],
    [reject(noResponse()), CREATE_TIMEOUT_MESSAGE],
    [
      reject(Object.assign(noResponse(), { config: { _sentOffline: true, _failedAfterMs: 10 } })),
      OFFLINE_MESSAGE,
    ],
    [reject(serverError(429, 'RATE_LIMITED', '요청이 너무 많습니다.')), '요청이 너무 많습니다.'],
    [() => Promise.resolve({ success: false }), '조회 페이지 생성에 실패했습니다.'],
  ]
  for (const [send, message] of cases) {
    assert.deepEqual(await getCreateError(send), { kind: 'other', message })
  }
})

test('만들기에서_탭이_없어졌으면_그_탭을_빼고_다시_고르게_한다', () => {
  const error = { kind: 'tabMissing', message: '탭 없음' }
  const next = setSheetCreateError(getPickedSource(), error)
  assert.deepEqual(next.tabs, [TABS[1], TABS[2]])
  assert.equal(next.tab, null)
  assert.equal(next.dataset, null)
  assert.equal(next.error, error)
})

test('만들기에서_시트를_고르는_칸에서_풀_오류는_고른_것을_두고_그_칸에_남긴다', () => {
  const source = getPickedSource()
  for (const kind of ['permission', 'reconnect', 'content', 'notFound', 'office']) {
    const error = { kind, message: '' }
    assert.deepEqual(setSheetCreateError(source, error), { ...source, error })
  }
})

test('만들기에서_시트_칸에_남기지_않는_오류가_나면_앞서_남긴_문구를_지운다', () => {
  // 남기면 '다시 읽기'가 나와, 누르면 고른 항목이 지워진다. '페이지 생성' 버튼 위에서 알린다.
  // 앞 문구를 두면 이미 고친 시트를 다시 고치게 된다.
  const source = getPickedSource()
  const failedBefore = { ...source, error: { kind: 'content', message: '앞서 남긴 문구' } }
  for (const kind of ['retry', 'tooLarge', 'other']) {
    assert.deepEqual(setSheetCreateError(failedBefore, { kind, message: '' }), source, kind)
  }
})

test('만들기에_실패한_까닭을_알릴_곳을_오류로_가른다', () => {
  // 시트 칸에 남긴 오류는 화면 위쪽에 있어 토스트로도 알린다.
  for (const kind of ['reconnect', 'content', 'notFound', 'office', 'tabMissing']) {
    assert.equal(getCreateFailurePlace({ kind, message: '' }), 'toast', kind)
  }
  assert.equal(getCreateFailurePlace({ kind: 'permission', message: '' }), 'modal')
  for (const kind of ['retry', 'tooLarge', 'other']) {
    assert.equal(getCreateFailurePlace({ kind, message: '' }), 'banner', kind)
  }
})

test('명단을_읽기_전에_만들기를_누르면_먼저_할_일을_알린다', () => {
  const picked = { ...getPickedSource(), tab: null, dataset: null }
  assert.equal(getUnreadyMessage(EMPTY_SHEET_SOURCE), '시트를 먼저 골라주세요')
  assert.equal(getUnreadyMessage(picked), '탭을 먼저 골라주세요')
  const error = { kind: 'content', message: '1행의 표 제목을 지워 주세요.' }
  assert.equal(getUnreadyMessage({ ...picked, tab: TABS[2], error }), error.message)
  // 고를 탭이 없는데 탭을 고르라고 하지 않는다.
  const noTabs = { ...picked, tabs: [], error: findTabsError([]) }
  assert.equal(
    getUnreadyMessage(noTabs),
    '보이는 탭이 없습니다. 시트에서 탭 숨기기를 해제하거나 다른 시트를 골라 주세요.',
  )
  assert.equal(getUnreadyMessage(getPickedSource()), null)
})

test('미리보기의_빈_자리에_지금_상태를_적는다', () => {
  const picked = { ...getPickedSource(), tab: null, dataset: null }
  const withError = (kind) => ({ ...picked, tab: TABS[0], error: { kind, message: '' } })
  const getTitle = (source) => getSheetPreviewState(source).title

  assert.equal(getTitle(EMPTY_SHEET_SOURCE), '시트를 먼저 골라주세요')
  assert.equal(getTitle({ ...picked, status: 'tabs' }), '시트를 읽는 중입니다')
  assert.equal(getTitle({ ...picked, tab: TABS[0], status: 'rows' }), '시트를 읽는 중입니다')
  assert.equal(getTitle(picked), '탭을 먼저 골라주세요')
  assert.equal(
    getTitle({ ...picked, error: { kind: 'tabMissing', message: '' } }),
    '탭을 먼저 골라주세요',
  )
  assert.match(getSheetPreviewState(withError('content')).description, /시트를 고치고 ‘다시 읽기’/)
  // 시트를 고쳐서 풀리지 않는 오류에는 고치라는 말을 붙이지 않는다.
  for (const kind of ['permission', 'reconnect', 'notFound', 'office', 'retry']) {
    assert.deepEqual(getSheetPreviewState(withError(kind)), {
      title: '시트 내용을 읽지 못했습니다',
      description: null,
    })
  }
  assert.deepEqual(getSheetPreviewState({ ...picked, tabs: [], error: findTabsError([]) }), {
    title: '보이는 탭이 없습니다',
    description:
      '시트에서 탭 숨기기를 해제하고 ‘다시 읽기’를 누르면 이 영역에 데이터 미리보기가 표시됩니다.',
  })
  // 고르기 전에 창을 열지 못했으면 아직 고른 시트가 없다.
  const pickFailed = { ...EMPTY_SHEET_SOURCE, error: { kind: 'picker', message: '' } }
  assert.equal(getTitle(pickFailed), '시트를 먼저 골라주세요')
  // 탭 목록은 읽었으므로 탭을 고르면 된다.
  assert.equal(
    getTitle({ ...picked, error: { kind: 'picker', message: '' } }),
    '탭을 먼저 골라주세요',
  )
})

test('만들기에서_같은_오류가_다시_나도_새_오류로_다룬다', () => {
  // 권한 안내 창은 닫은 오류와 다른 오류일 때 다시 열린다.
  const error = serverError(403, 'GOOGLE-403')
  assert.notEqual(getSheetCreateError(error), getSheetCreateError(error))
})
