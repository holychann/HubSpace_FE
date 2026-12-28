// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getOnlyTab, getVisibleTabs, toSheetPickError, toSheetReadError } from './sheetSource.js'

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

test('같은_오류가_다시_나도_새_오류로_다룬다', () => {
  // 권한 안내 창은 닫은 오류와 다른 오류일 때 다시 열린다.
  const error = serverError(403, 'GOOGLE-403')
  assert.notEqual(toSheetReadError(error), toSheetReadError(error))
  assert.notEqual(toSheetPickError(error), toSheetPickError(error))
})
