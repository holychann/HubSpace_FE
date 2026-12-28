// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CREATE_TIMEOUT_MESSAGE } from '../../../apis/requestTimeout.js'
import { submitFileEvent } from '../../csvCreatePage/utils/fileEventCreate.js'
import {
  EMPTY_SHEET_SOURCE,
  getOnlyTab,
  getSheetCreateError,
  getSheetPreviewState,
  getUnreadyMessage,
  getVisibleTabs,
  setSheetCreateError,
  toSheetCreateRequest,
  toSheetPickError,
  toSheetReadError,
} from './sheetCreate.js'

const serverError = (status, errorCode, errorMessage = '서버 문구') =>
  Object.assign(new Error(errorMessage), {
    isAxiosError: true,
    response: { status, data: { success: false, error: { errorCode, errorMessage } } },
  })
const noResponse = () =>
  Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' })
const RETRY_MESSAGE = 'Google에서 시트를 읽어 오지 못했습니다. 잠시 후 다시 읽어 주세요.'

const TABS = ['납부 확인', '환불 요청', '회비 사용 내역', '1학년', '2학년', '3학년', '4학년'].map(
  (title, sheetId) => ({ sheetId, title }),
)
const getPickedSource = () => ({
  ...EMPTY_SHEET_SOURCE,
  spreadsheetId: 'sheet-1',
  spreadsheetName: '2026-2 학생회비 납부 명단',
  tabs: TABS.slice(0, 3),
  tab: TABS[0],
  dataset: { headers: ['이름', '학번'] },
})

test('시트를_읽지_못한_까닭을_오류_코드로_가른다', () => {
  const cases = [
    [403, 'GOOGLE-403', 'permission', 'Google 권한이 필요합니다.'],
    [
      502,
      'GOOGLE-400',
      'reconnect',
      'Google 연결이 끊겨 시트를 읽을 수 없습니다. Google 권한을 허용해 주세요.',
    ],
    [
      400,
      'SHEET-400-FILE',
      'office',
      '엑셀 파일은 연결할 수 없어요. Google 스프레드시트로 저장한 뒤 다시 고르거나 ‘파일로 만들기’를 이용해주세요.',
    ],
    [400, 'SHEET-400-LARGE', 'tooLarge', '시트가 너무 커서 읽을 수 없어요. (10MB 초과)'],
    [
      404,
      'SHEET-404',
      'notFound',
      '시트를 읽을 수 없습니다. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없습니다. 다른 시트를 골라 주세요.',
    ],
    [502, 'GOOGLE-500', 'retry', RETRY_MESSAGE],
  ]
  for (const [status, code, kind, message] of cases) {
    assert.deepEqual(toSheetReadError(serverError(status, code)), { kind, message }, code)
  }
})

test('탭이_없어졌으면_고른_탭의_이름을_알린다', () => {
  assert.deepEqual(toSheetReadError(serverError(404, 'SHEET-404-TAB'), '납부 확인'), {
    kind: 'tabMissing',
    message: '시트에서 ‘납부 확인’ 탭을 찾을 수 없습니다. 탭을 다시 골라 주세요.',
  })
})

test('시트_내용이_잘못됐으면_서버_문구를_그대로_보인다', () => {
  const message = '명단은 최대 30,000행까지 올릴 수 있습니다.'
  assert.deepEqual(toSheetReadError(serverError(400, 'EVENT-400', message)), {
    kind: 'content',
    message,
  })
})

test('답이_없거나_읽지_못했거나_모르는_오류면_다시_읽게_한다', () => {
  const unreadable = Object.assign(new Error('뜻밖의 답'), { isSheetResponseUnreadable: true })
  // success 가 없는 500 본문
  const bareError = Object.assign(new Error('Request failed with status code 500'), {
    isAxiosError: true,
    response: {
      status: 500,
      data: { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' },
    },
  })
  const htmlError = Object.assign(new Error('Request failed with status code 502'), {
    isAxiosError: true,
    response: { status: 502, data: '<html></html>' },
  })
  const errors = [
    noResponse(),
    unreadable,
    serverError(500, 'COMMON-500'),
    bareError,
    htmlError,
    serverError(400, 'EVENT-400', ''),
    new Error('중복 요청 차단됨'),
    undefined,
  ]
  for (const error of errors) {
    assert.deepEqual(toSheetReadError(error), { kind: 'retry', message: RETRY_MESSAGE })
  }
})

test('서버_문구가_없으면_다시_읽기_문구를_쓴다', () => {
  for (const errorDetail of [
    { errorCode: 'EVENT-400' },
    { errorCode: 'EVENT-400', errorMessage: null },
  ]) {
    // createApiClient 는 서버 문구가 없으면 axios 의 영어 문구를 그대로 둔다.
    const error = Object.assign(new Error('Request failed with status code 400'), {
      isAxiosError: true,
      response: { status: 400, data: { success: false, error: errorDetail } },
    })
    assert.deepEqual(toSheetReadError(error), { kind: 'retry', message: RETRY_MESSAGE })
  }
})

test('선택_창을_열지_못하면_다시_시도하게_하고_권한과_연결은_따로_알린다', () => {
  const message = 'Google 파일 선택 창을 열지 못했습니다. 잠시 후 다시 시도해 주세요.'
  for (const error of [new Error('창의 오류'), noResponse(), serverError(502, 'GOOGLE-500')]) {
    assert.deepEqual(toSheetPickError(error), { kind: 'picker', message })
  }
  assert.equal(toSheetPickError(serverError(403, 'GOOGLE-403')).kind, 'permission')
  assert.equal(toSheetPickError(serverError(502, 'GOOGLE-400')).kind, 'reconnect')
})

test('탭이_하나면_고르기를_건너뛴다', () => {
  assert.equal(getOnlyTab(TABS.slice(0, 1)), TABS[0])
  assert.equal(getOnlyTab(TABS.slice(0, 2)), null)
  assert.equal(getOnlyTab([]), null)
})

test('탭이_일곱_개부터_나머지를_접는다', () => {
  assert.deepEqual(getVisibleTabs(TABS.slice(0, 6)), { visible: TABS.slice(0, 6), moreLabel: null })
  assert.deepEqual(getVisibleTabs(TABS), {
    visible: TABS.slice(0, 5),
    moreLabel: '나머지 2개 탭 보기',
  })
})

test('접힌_탭을_골라_두었으면_모두_펼친다', () => {
  assert.equal(getVisibleTabs(TABS, TABS[4]).moreLabel, '나머지 2개 탭 보기')
  assert.deepEqual(getVisibleTabs(TABS, TABS[6]), { visible: TABS, moreLabel: null })
})

test('생성_요청에_고른_값을_담는다', () => {
  const source = getPickedSource()
  const request = toSheetCreateRequest({
    eventTitle: '학생회비 납부 여부 조회',
    source,
    searchColumns: ['이름', '학번'],
    displayColumns: ['납부 여부'],
  })
  assert.deepEqual(request, {
    eventTitle: '학생회비 납부 여부 조회',
    spreadsheetId: 'sheet-1',
    sheetId: 0,
    searchColumns: ['이름', '학번'],
    displayColumns: ['납부 여부'],
  })
  // 엑셀 만들기처럼 표시 항목을 고르지 않았으면 null 을 보낸다.
  const withoutDisplay = toSheetCreateRequest({
    eventTitle: '',
    source,
    searchColumns: [],
    displayColumns: [],
  })
  assert.equal(withoutDisplay.displayColumns, null)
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
  assert.equal(
    (await getCreateError(reject(serverError(502, 'GOOGLE-500')))).message,
    RETRY_MESSAGE,
  )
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
  // 남기면 '다시 읽기'가 나와, 누르면 고른 항목이 지워진다. 토스트로만 알린다.
  // 앞 문구를 두면 이미 고친 시트를 다시 고치게 된다.
  const source = getPickedSource()
  const failedBefore = { ...source, error: { kind: 'content', message: '앞서 남긴 문구' } }
  for (const kind of ['retry', 'tooLarge', 'other']) {
    assert.deepEqual(setSheetCreateError(failedBefore, { kind, message: '' }), source, kind)
  }
})

test('명단을_읽기_전에_만들기를_누르면_먼저_할_일을_알린다', () => {
  const picked = { ...getPickedSource(), tab: null, dataset: null }
  assert.equal(getUnreadyMessage(EMPTY_SHEET_SOURCE), '시트를 먼저 골라주세요')
  assert.equal(getUnreadyMessage(picked), '탭을 먼저 골라주세요')
  const error = { kind: 'content', message: '1행의 표 제목을 지워 주세요.' }
  assert.equal(getUnreadyMessage({ ...picked, tab: TABS[2], error }), error.message)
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
  // 고르기 전에 창을 열지 못했으면 아직 고른 시트가 없다.
  const pickFailed = { ...EMPTY_SHEET_SOURCE, error: { kind: 'picker', message: '' } }
  assert.equal(getTitle(pickFailed), '시트를 먼저 골라주세요')
  // 탭 목록은 읽었으므로 탭을 고르면 된다.
  assert.equal(
    getTitle({ ...picked, error: { kind: 'picker', message: '' } }),
    '탭을 먼저 골라주세요',
  )
})

test('같은_오류가_다시_나도_새_오류로_다룬다', () => {
  // 권한 안내 창은 닫은 오류와 다른 오류일 때 다시 열린다.
  const error = serverError(403, 'GOOGLE-403')
  assert.notEqual(toSheetReadError(error), toSheetReadError(error))
  assert.notEqual(toSheetPickError(error), toSheetPickError(error))
  assert.notEqual(getSheetCreateError(error), getSheetCreateError(error))
})
