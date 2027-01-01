// 구글 시트로 만든 페이지와 시트 API 의 로컬 미리보기. 운영 묶음에 들어가지 않도록 localPreview.js 가 개발 모드에서만 불러온다.
// '시트 내용 반영'의 답을 페이지 ID(preview-sheet-<name>)로 고른다. 연결된 스프레드시트의 ID 는 preview-spreadsheet-<name> 이다.
// 평소 목록에는 success 와 issues 만 있고, /dashboard?sheetPreview=all 로 열면 나머지 카드도 목록에 더해진다.
// 상세와 공개 조회는 목록에 없는 페이지도 된다. 반영하거나 다시 골라서 바뀐 값은 새로고침하면 처음 상태로 돌아간다.
//
// name               | 반영의 답                                              | 시안
// success            | 250명 반영                                             | 1-01
// issues             | 250명 반영, 빈 행 2개와 겹친 묶음 1개                  | 1-03
// same-content       | 248명 그대로(changed: false), 반영 시각만 바뀜         | 없음
// too-soon           | 429 SHEET-429, 12초 뒤에 다시 받음                     | 없음
// locked             | 250명 반영. 새로고침한 때부터 24초 동안 잠겨 있음      | 없음
// many-issues        | 214명 반영, 빈 행 36개와 겹친 묶음 6개                 | 1-16
// large-group        | 250명 반영, 겹친 묶음 1개에 15행                       | 없음
// long-names         | many-issues 와 같음. 시트 이름과 탭 이름이 김          | 1-15, 1-25
// column-missing     | 400 EVENT-400, 저장한 항목 이름이 1행에 없음           | 1-04
// tab-missing        | 404 SHEET-404-TAB                                      | 1-05
// not-found          | 404 SHEET-404                                          | 1-06
// reconnect          | 502 GOOGLE-400                                         | 1-07
// content-error      | 400 EVENT-400, 3번째 열의 이름이 비어 있음             | 1-08
// conflict           | 409 EVENT-409, 반영 시각이 바뀌어 있음                 | 1-09
// google-error       | 502 GOOGLE-500                                         | 1-10
// no-response        | 응답 없음, 반영 시각은 그대로                          | 1-11, 1-13, 1-14
// no-response-synced | 응답 없음, 반영은 끝나 반영 시각이 바뀌어 있음         | 1-11, 1-12
// server-error       | 500 COMMON-500                                         | 없음
// server-error-bare  | 500, success 가 없는 본문                              | 없음
// permission         | 403 GOOGLE-403                                         | 없음
// office-file        | 400 SHEET-400-FILE                                     | 없음
// too-large          | 400 SHEET-400-LARGE                                    | 없음
//
// 성공한 답의 changed 는 same-content 만 false 다. 그 페이지는 다시 골라 저장해도 false 로 답한다.
// 목록과 상세는 서버처럼 마지막 반영에서 30초가 지나지 않은 페이지에 남은 초(sheetSyncRetryAfterSeconds)를 준다.
// 반영은 30초 간격으로 거절하지 않는다. too-soon 만 누를 때마다 거절하고, 다시 고르기의 저장은 서버처럼 받는다.
//
// 만들기와 다시 고르기에서는 같은 이름의 시트를 읽는다. 구글 파일 선택 창 대신 화면 주소의 sheetPreview 로 시트를 고른다
// (/newsheet?sheetPreview=issues). 없거나 all 이면 success 다. 시트를 읽은 답은 이렇다.
// success            | 탭 3개: 명단, 빈 탭(2-12), 1행이 표 제목인 탭(2-09)
// issues             | 탭 1개. 명단에 확인할 행이 있음(2-07)
// many-issues        | success 와 같은 탭. 명단에 확인할 행이 많음
// large-group        | success 와 같은 탭. 명단에 이름과 학번이 같은 행이 15개
// long-names         | many-issues 와 같고 시트와 탭의 이름이 김
// column-missing     | success 와 같은 탭. 1행에 '납부 여부'가 없음
// tab-missing        | success 와 같은 탭. 저장된 탭(sheetId 0)이 없음
// content-error      | success 와 같은 탭. 3번째 열의 이름이 비어 있음(2-10)
// not-found, reconnect, google-error, permission, office-file, too-large | 탭 목록도 탭의 내용도 반영과 같은 오류
// 그 밖의 페이지     | success 와 같음
// too-many-rows      | 페이지 없음. 명단 탭을 읽으면 400 EVENT-400, 30,000행 초과(2-11)
// many-tabs          | 페이지 없음. 탭 7개
// renamed-columns    | 페이지 없음. 1행에 '학번', '납부일', '납부 금액'이 없음(3-04)
// checkboxes         | 페이지 없음. 탭 2개: 신청자 2명과 체크박스만 든 빈 행 997개, 거기에 학번이 빠진 신청자 1명을 더한 탭
// hidden-tabs        | 페이지 없음. 탭을 모두 숨겨 보이는 탭이 없음
// 아래 다섯은 탭과 명단은 success 처럼 읽히고 만들기와 다시 고르기의 저장만 실패한다. 명단을 읽은 뒤에 시트를 고치거나 지운 경우다.
// create-content-error | 페이지 없음. 400 EVENT-400, 고른 항목이 1행에 없음
// create-tab-missing   | 페이지 없음. 404 SHEET-404-TAB
// create-not-found     | 페이지 없음. 404 SHEET-404
// create-google-error  | 페이지 없음. 502 GOOGLE-500
// create-too-large     | 페이지 없음. 400 SHEET-400-LARGE
const serverError = (status, errorCode, errorMessage, extra = {}) => ({
  status,
  data: { success: false, error: { errorCode, errorMessage, ...extra } },
})
const NO_RESPONSE = {}
const SHEET_NOT_FOUND = serverError(
  404,
  'SHEET-404',
  '시트를 열 수 없습니다. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없습니다.',
)
const SHEET_TAB_NOT_FOUND = serverError(404, 'SHEET-404-TAB', '시트에서 탭을 찾을 수 없습니다.')
const SHEET_TOO_LARGE = serverError(400, 'SHEET-400-LARGE', '시트가 너무 커서 읽을 수 없습니다.')
const GOOGLE_ERROR = serverError(502, 'GOOGLE-500', 'Google API 호출 중 오류가 발생하였습니다.')

const DEFAULT_SPREADSHEET_NAME = '2026-2 학생회비 납부 명단'
const LONG_TAB_TITLE = '납부 확인 (12월 4주차까지 입금 확인)'

// 시트 첫 사람의 값. 항목 순서는 시트의 1행과 같고, 공개 조회의 답으로도 쓴다.
const FIRST_PERSON = {
  이름: '조성찬',
  학번: '24',
  전화번호: '010-1234-5678',
  '납부 여부': '납부',
  납부일: '2026-12-03',
  '납부 금액': '30,000원',
}

// 서버의 시각 형식(시간대 없는 'YYYY-MM-DDTHH:mm:ss')
const toServerTime = (date) => {
  const pad = (value) => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${day}T${date.toTimeString().slice(0, 8)}`
}

const daysFromToday = (days, hours, minutes) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(hours, minutes, 0)
  return toServerTime(date)
}

// 시트에서 확인할 행. 명단의 내용과 반영의 답을 모두 여기서 만들어 서로 어긋나지 않게 한다.
// missing 은 학번이 빈 행의 번호, duplicates 는 이름과 학번이 같은 행들의 번호다.
const NO_ISSUES = { missing: [], duplicates: [] }
const FEW_ISSUES = { missing: [17, 42], duplicates: [[8, 31]] }
const MANY_ISSUES = {
  missing: [17, 42, ...Array.from({ length: 34 }, (_, i) => 100 + i)],
  duplicates: [
    [8, 31],
    [15, 77],
    [21, 64],
    [27, 90],
    [33, 58],
    [46, 83],
  ],
}
const LARGE_GROUP = {
  missing: [],
  duplicates: [[8, 31, ...Array.from({ length: 13 }, (_, i) => 40 + i)]],
}

// 서버처럼 빈 행과 겹친 묶음, 한 묶음의 행 번호는 전체 개수와 함께 10개까지만 준다.
const toIssueAnswer = ({ missing, duplicates }) => ({
  missingRowCount: missing.length,
  missingColumns: missing.length > 0 ? ['학번'] : [],
  missingRows: missing.slice(0, 10).map((rowNumber) => ({ rowNumber, columns: ['학번'] })),
  duplicateGroupCount: duplicates.length,
  duplicateGroups: duplicates
    .slice(0, 10)
    .map((rowNumbers) => ({ rowNumbers: rowNumbers.slice(0, 10), rowCount: rowNumbers.length })),
})

// rows[N-1] 이 시트의 N행이다. count 는 1행을 뺀 행 수다.
const getRoster = ({
  header = Object.keys(FIRST_PERSON),
  count = 248,
  issues = NO_ISSUES,
} = {}) => {
  const names = ['조성찬', '김하늘', '이도윤', '박서연', '최지우']
  const [, , ...values] = Object.values(FIRST_PERSON)
  const rows = [
    header,
    ...Array.from({ length: count }, (_, i) => [
      names[i % names.length],
      String(24 + i),
      ...values,
    ]),
  ]
  for (const rowNumber of issues.missing) rows[rowNumber - 1][1] = ''
  for (const [first, ...others] of issues.duplicates) {
    for (const rowNumber of others) {
      rows[rowNumber - 1].splice(0, 2, ...rows[first - 1].slice(0, 2))
    }
  }
  return rows
}

// 페이지에 저장된 항목 이름 중 일부가 바뀐 명단
const getRenamedRoster = (count) => [
  ['이름', '학번 8자리', '납부 여부', '입금일'],
  ...getRoster({ count })
    .slice(1)
    .map(([name, studentId, , status, paidDate]) => [name, studentId, status, paidDate]),
]

// 체크박스를 1,000행까지 미리 넣어 둔 출석부. 체크하지 않은 칸은 FALSE 로 읽힌다.
const getCheckboxRoster = (applicants) => [
  ['이름', '학번', '출석'],
  ...applicants,
  ...Array.from({ length: 997 }, () => ['', '', 'FALSE']),
]
const CHECKBOX_APPLICANTS = [
  ['김민수', '20250001', 'TRUE'],
  ['이서연', '20250002', 'FALSE'],
]

// 빈 탭(2-12)과 1행에 표 제목이 있는 탭(2-09)을 함께 둔다. 서버처럼 빈 행은 [] 이고 나머지 행은 폭이 같다.
const getDefaultTabs = (rosterTab) => [
  { sheetId: 0, title: '납부 확인', rows: getRoster(), ...rosterTab },
  { sheetId: 1, title: '환불 요청', rows: [] },
  {
    sheetId: 2,
    title: '회비 사용 내역',
    rows: [
      ['2026-2 학생회비 사용 내역', '', ''],
      [],
      ['날짜', '내용', '금액'],
      ['2026-10-02', 'MT 버스 대절', '900,000원'],
    ],
  },
]

// failure      : 반영의 답. 없으면 savedCount(없으면 250)명을 반영하고 성공한다.
// isUnreadable : 시트를 읽는 것부터 실패한다. 탭 목록과 탭의 내용을 읽을 때도 같은 답을 준다.
// isSaveFailure: 시트와 관계없이 저장에서 난 실패. 다른 시트로 다시 골라도 같은 답을 준다.
// isSavedAnyway: 답은 못 받았지만 저장은 끝났다.
// isSameContent: 시트의 내용이 저장된 명단과 같다. 서버는 명단을 다시 저장하지 않고 반영 시각만 바꾼다.
// syncedSecondsAgo: 새로고침한 때에서 몇 초 전에 반영한 페이지인지. 없으면 4일 전이다.
// getTabs      : 시트의 지금 탭. 없으면 getDefaultTabs() 다.
const SHEET_CASES = [
  { name: 'success', eventTitle: '학생회비 납부 여부 조회' },
  {
    name: 'issues',
    eventTitle: '2026-2 MT 신청 확인',
    spreadsheetName: '2026-2 MT 신청자 명단',
    tabTitle: '신청자',
    issues: FEW_ISSUES,
    getTabs: () => [
      { sheetId: 0, title: '신청자', rows: getRoster({ count: 252, issues: FEW_ISSUES }) },
    ],
  },
  {
    name: 'same-content',
    eventTitle: '시트에 바뀐 내용이 없음',
    savedCount: 248,
    isSameContent: true,
  },
  {
    name: 'too-soon',
    eventTitle: '반영한 지 30초가 지나지 않음',
    failure: serverError(
      429,
      'SHEET-429',
      '방금 반영했습니다. 30초가 지난 뒤에 다시 눌러 주세요.',
      { retryAfterSeconds: 12 },
    ),
  },
  { name: 'locked', eventTitle: '화면을 열 때부터 반영이 잠김', syncedSecondsAgo: 6 },
  {
    name: 'many-issues',
    eventTitle: '1-16 확인할 행이 많음',
    issues: MANY_ISSUES,
    savedCount: 214,
    getTabs: () => getDefaultTabs({ rows: getRoster({ count: 250, issues: MANY_ISSUES }) }),
  },
  {
    name: 'large-group',
    eventTitle: '겹친 묶음 하나에 15행',
    issues: LARGE_GROUP,
    getTabs: () => getDefaultTabs({ rows: getRoster({ count: 250, issues: LARGE_GROUP }) }),
  },
  {
    name: 'long-names',
    eventTitle: '1-25 긴 시트 이름과 탭 이름',
    spreadsheetName: '2026학년도 2학기 학생회비 납부 명단 (환불자 제외, 12월 확인본) 최종',
    tabTitle: LONG_TAB_TITLE,
    issues: MANY_ISSUES,
    savedCount: 214,
    getTabs: () =>
      getDefaultTabs({
        title: LONG_TAB_TITLE,
        rows: getRoster({ count: 250, issues: MANY_ISSUES }),
      }),
  },
  {
    name: 'column-missing',
    eventTitle: '1-04 항목 이름이 시트에 없음',
    failure: serverError(400, 'EVENT-400', '시트의 1행에서 ‘납부 여부’ 항목을 찾을 수 없어요.'),
    getTabs: () =>
      getDefaultTabs({
        rows: getRoster({
          header: ['이름', '학번', '전화번호', '납부 확인', '납부일', '납부 금액'],
        }),
      }),
  },
  {
    name: 'tab-missing',
    eventTitle: '1-05 탭이 시트에 없음',
    failure: SHEET_TAB_NOT_FOUND,
    getTabs: () => getDefaultTabs({ sheetId: 3, title: '12월 납부 확인' }),
  },
  {
    name: 'not-found',
    eventTitle: '1-06 시트를 열 수 없음',
    failure: SHEET_NOT_FOUND,
    isUnreadable: true,
  },
  {
    name: 'reconnect',
    eventTitle: '1-07 Google 연결이 끊김',
    failure: serverError(502, 'GOOGLE-400', '유효하지 않는 값입니다.'),
    isUnreadable: true,
  },
  {
    name: 'content-error',
    eventTitle: '1-08 시트 내용이 잘못됨',
    failure: serverError(400, 'EVENT-400', '1행(헤더): 3번째 열의 이름이 비어 있습니다.'),
    getTabs: () =>
      getDefaultTabs({
        rows: getRoster({ header: ['이름', '학번', '', '납부 여부', '납부일', '납부 금액'] }),
      }),
  },
  {
    name: 'conflict',
    eventTitle: '1-09 다른 반영이 먼저 끝남',
    failure: serverError(
      409,
      'EVENT-409',
      '다른 명단 교체가 먼저 완료되었습니다. 최신 명단을 확인한 뒤 다시 시도해 주세요.',
    ),
    isSaveFailure: true,
  },
  {
    name: 'google-error',
    eventTitle: '1-10 Google에서 읽지 못함',
    failure: GOOGLE_ERROR,
    isUnreadable: true,
  },
  {
    name: 'no-response',
    eventTitle: '1-13 응답 없음, 반영 시각 그대로',
    failure: NO_RESPONSE,
    isSaveFailure: true,
  },
  {
    name: 'no-response-synced',
    eventTitle: '1-12 응답 없음, 반영은 끝남',
    failure: NO_RESPONSE,
    isSaveFailure: true,
    isSavedAnyway: true,
  },
  {
    name: 'server-error',
    eventTitle: '서버 오류 500',
    failure: serverError(500, 'COMMON-500', '서버 내부 오류입니다.'),
    isSaveFailure: true,
  },
  {
    name: 'server-error-bare',
    eventTitle: '서버 오류 500, success 없는 본문',
    failure: {
      status: 500,
      data: { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' },
    },
    isSaveFailure: true,
  },
  {
    name: 'permission',
    eventTitle: 'Google 권한이 없음',
    failure: serverError(403, 'GOOGLE-403', 'Google 권한이 필요합니다.'),
    isUnreadable: true,
  },
  {
    name: 'office-file',
    eventTitle: '구글 시트가 아닌 엑셀 파일',
    failure: serverError(
      400,
      'SHEET-400-FILE',
      'Google 스프레드시트 형식이 아니라 연결할 수 없습니다.',
    ),
    isUnreadable: true,
  },
  {
    name: 'too-large',
    eventTitle: '시트가 너무 큼',
    failure: SHEET_TOO_LARGE,
    isUnreadable: true,
  },
]

// 페이지 없이 만들기와 다시 고르기에서 고를 수만 있는 시트. saveFailure 는 저장의 답이고, 없으면 저장에 성공한다.
const SHEETS_WITHOUT_PAGE = [
  {
    name: 'too-many-rows',
    // 서버는 30,000행을 넘으면 행을 주지 않고 오류로 답한다.
    getTabs: () =>
      getDefaultTabs({
        failure: serverError(400, 'EVENT-400', '명단은 최대 30,000행까지 올릴 수 있습니다.'),
      }),
  },
  {
    name: 'many-tabs',
    getTabs: () => [
      ...getDefaultTabs(),
      ...['1학년', '2학년', '3학년', '4학년'].map((title, i) => ({
        sheetId: 3 + i,
        title,
        rows: getRoster({ count: 62 }),
      })),
    ],
  },
  {
    name: 'renamed-columns',
    spreadsheetName: '2026-2 학생회비 납부 명단 최종본',
    getTabs: () => [
      { sheetId: 0, title: '1차 납부', rows: getRenamedRoster(131) },
      { sheetId: 1, title: '2차 납부', rows: getRenamedRoster(58) },
      { sheetId: 2, title: '환불 요청', rows: [] },
    ],
  },
  {
    name: 'checkboxes',
    spreadsheetName: '2026 신입생 출석부',
    getTabs: () => [
      { sheetId: 0, title: '신청자 명단', rows: getCheckboxRoster(CHECKBOX_APPLICANTS) },
      {
        sheetId: 1,
        title: '학번 누락',
        rows: getCheckboxRoster([...CHECKBOX_APPLICANTS, ['박지훈', '', 'FALSE']]),
      },
    ],
  },
  { name: 'hidden-tabs', spreadsheetName: '2026 동아리 명단', getTabs: () => [] },
  {
    name: 'create-content-error',
    saveFailure: serverError(400, 'EVENT-400', '시트의 1행에서 ‘학번’ 항목을 찾을 수 없어요.'),
  },
  { name: 'create-tab-missing', saveFailure: SHEET_TAB_NOT_FOUND },
  { name: 'create-not-found', saveFailure: SHEET_NOT_FOUND },
  { name: 'create-google-error', saveFailure: GOOGLE_ERROR },
  { name: 'create-too-large', saveFailure: SHEET_TOO_LARGE },
]

// 실제 서버의 실패처럼 axios 오류 모양으로 만든다. createApiClient 처럼 success: false 인 본문의 문구만 오류 문구로 옮긴다.
const createPreviewError = ({ status, data }) =>
  status
    ? Object.assign(
        new Error(data.error?.errorMessage ?? `Request failed with status code ${status}`),
        { isAxiosError: true, response: { status, data } },
      )
    : Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' })

const notFound = (url) => Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))

const replyAfter = (delayMs, reply) =>
  new Promise((resolve) => setTimeout(resolve, delayMs)).then(reply)

// '/v1/events/preview-sheet-<name>/<action>' 에서 페이지와 할 일을 꺼낸다. 상세 조회의 action 은 '' 다.
const parsePageUrl = (url) => {
  const { pathname, searchParams } = new URL(url, 'http://hubspace.local')
  const [, name, action = ''] =
    pathname.match(/^\/v1\/events\/preview-sheet-([^/]+)(?:\/(.+))?$/) ?? []
  return { sheetCase: SHEET_CASES.find((item) => item.name === name), action, searchParams }
}

// 이 파일은 새로고침할 때마다 한 번 불러온다.
const LOADED_AT = Date.now()

// 반영하거나 다시 골라서 바뀐 값
const changedEvents = new Map()
const changedColumns = new Map()

const getEvent = ({ name, eventTitle, spreadsheetName, tabTitle, syncedSecondsAgo }) => ({
  id: `preview-sheet-${name}`,
  eventTitle,
  eventType: 'FILE',
  isActive: true,
  createdAt: daysFromToday(-4, 9, 0),
  count: 248,
  viewCount: 94,
  activeUntil: daysFromToday(26, 9, 0),
  fileName: spreadsheetName ?? DEFAULT_SPREADSHEET_NAME,
  sheetSpreadsheetId: `preview-spreadsheet-${name}`,
  sheetTabId: 0,
  sheetTabName: tabTitle ?? '납부 확인',
  sheetSyncedAt: syncedSecondsAgo
    ? toServerTime(new Date(LOADED_AT - syncedSecondsAgo * 1000))
    : daysFromToday(-4, 18, 5),
  ...changedEvents.get(name),
})

// 로그인해서 읽는 목록과 상세에만 있는 값을 더한다. 30초가 지났으면 null 이다.
const getPrivateEvent = (sheetCase) => {
  const event = getEvent(sheetCase)
  const remaining = 30 - (Date.now() - new Date(event.sheetSyncedAt)) / 1000
  return { ...event, sheetSyncRetryAfterSeconds: remaining > 0 ? Math.ceil(remaining) : null }
}

// 입력 예시는 success 에만 있다.
const getColumns = ({ name }) =>
  changedColumns.get(name) ?? {
    searchColumns: ['이름', '학번'],
    searchPlaceholders: name === 'success' ? { 학번: '예) 2024123456' } : {},
    displayColumns: ['납부 여부', '납부일', '납부 금액'],
  }

const findSheet = (spreadsheetId) =>
  [...SHEET_CASES, ...SHEETS_WITHOUT_PAGE].find(
    ({ name }) => spreadsheetId === `preview-spreadsheet-${name}`,
  )

const readSpreadsheet = (spreadsheetId) => {
  const sheetCase = findSheet(spreadsheetId)
  if (!sheetCase) throw createPreviewError(SHEET_NOT_FOUND)
  if (sheetCase.isUnreadable) throw createPreviewError(sheetCase.failure)

  return {
    spreadsheetName: sheetCase.spreadsheetName ?? DEFAULT_SPREADSHEET_NAME,
    tabs: sheetCase.getTabs?.() ?? getDefaultTabs(),
  }
}

const readTab = (spreadsheetId, sheetId) => {
  const { spreadsheetName, tabs } = readSpreadsheet(spreadsheetId)
  const tab = tabs.find((item) => item.sheetId === sheetId)
  if (!tab) throw createPreviewError(SHEET_TAB_NOT_FOUND)
  if (tab.failure) throw createPreviewError(tab.failure)

  return { spreadsheetName, tabTitle: tab.title, rows: tab.rows }
}

const save = (sheetCase, change, issues = sheetCase.issues ?? NO_ISSUES) => {
  changedEvents.set(sheetCase.name, {
    ...changedEvents.get(sheetCase.name),
    ...change,
    sheetSyncedAt: toServerTime(new Date()),
  })
  const event = getEvent(sheetCase)
  return {
    success: true,
    data: {
      eventId: event.id,
      rowCount: event.count,
      sheetSyncedAt: event.sheetSyncedAt,
      fileName: event.fileName,
      sheetTabName: event.sheetTabName,
      ...toIssueAnswer(issues),
      changed: !sheetCase.isSameContent,
    },
  }
}

const sync = (sheetCase) => {
  const change = { count: sheetCase.savedCount ?? 250 }
  if (!sheetCase.failure) return save(sheetCase, change)

  // 먼저 끝난 다른 반영(409)이나 답을 못 받은 이 반영이 명단과 반영 시각을 바꿔 두었다.
  if (sheetCase.failure.status === 409 || sheetCase.isSavedAnyway) save(sheetCase, change)
  throw createPreviewError(sheetCase.failure)
}

const relink = (
  sheetCase,
  { spreadsheetId, sheetId, searchColumns, searchPlaceholders, displayColumns },
) => {
  const { spreadsheetName, tabTitle, rows } = readTab(spreadsheetId, sheetId)
  // 먼저 끝난 다른 반영이 반영 시각만 바꿔 두었다. 고른 시트로는 바뀌지 않는다.
  if (sheetCase.failure?.status === 409) save(sheetCase, {})
  if (sheetCase.isSaveFailure && !sheetCase.isSavedAnyway) {
    throw createPreviewError(sheetCase.failure)
  }
  const { saveFailure, issues = NO_ISSUES } = findSheet(spreadsheetId)
  if (saveFailure) throw createPreviewError(saveFailure)

  changedColumns.set(sheetCase.name, {
    searchColumns,
    // 서버처럼 보내지 않았으면 저장된 예시를 그대로 둔다.
    searchPlaceholders: searchPlaceholders ?? getColumns(sheetCase).searchPlaceholders,
    displayColumns,
  })
  // 서버처럼 조회 항목이 하나라도 빈 행은 저장하지 않는다.
  const searchIndexes = searchColumns.map((column) => rows[0].indexOf(column))
  const change = {
    count: rows.slice(1).filter((row) => searchIndexes.every((index) => row[index])).length,
    fileName: spreadsheetName,
    sheetSpreadsheetId: spreadsheetId,
    sheetTabId: sheetId,
    sheetTabName: tabTitle,
  }
  const result = save(sheetCase, change, issues)
  if (sheetCase.isSavedAnyway) throw createPreviewError(sheetCase.failure)
  return result
}

const SHEET_REQUESTS = {
  '/v1/sheets/picker-token': () => ({
    accessToken: 'preview-picker-token',
    expiresInSeconds: 3599,
    appId: 'preview',
    apiKey: null,
  }),
  '/v1/sheets/tabs': ({ spreadsheetId }) => {
    const { spreadsheetName, tabs } = readSpreadsheet(spreadsheetId)
    return { spreadsheetName, tabs: tabs.map(({ sheetId, title }) => ({ sheetId, title })) }
  },
  '/v1/sheets/rows': ({ spreadsheetId, sheetId }) => readTab(spreadsheetId, sheetId),
  // 같은 이름의 페이지를 만든 것으로 답해 대시보드가 그 카드를 강조한다.
  '/v1/events/sheet': ({ spreadsheetId }) => {
    const sheet = findSheet(spreadsheetId)
    if (sheet?.saveFailure) throw createPreviewError(sheet.saveFailure)
    return { eventId: `preview-sheet-${sheet?.name}` }
  },
}

// 구글 파일 선택 창 대신 돌려줄 시트. search 는 화면 주소의 쿼리 문자열이다. 표에 없는 이름은 찾을 수 없는 시트가 된다.
export const pickSheetPreview = (search) => {
  const preview = new URLSearchParams(search).get('sheetPreview')
  const name = !preview || preview === 'all' ? 'success' : preview
  const sheetCase = [...SHEET_CASES, ...SHEETS_WITHOUT_PAGE].find((item) => item.name === name)
  return {
    id: `preview-spreadsheet-${name}`,
    name: sheetCase?.spreadsheetName ?? DEFAULT_SPREADSHEET_NAME,
  }
}

// 진행 중 목록에 더할 카드. search 는 화면 주소의 쿼리 문자열이다.
export const getSheetPreviewEvents = (search) => {
  const isAll = new URLSearchParams(search).get('sheetPreview') === 'all'
  return (isAll ? SHEET_CASES : SHEET_CASES.slice(0, 2)).map(getPrivateEvent)
}

export const getSheetPreview = (url) => {
  const { sheetCase, action } = parsePageUrl(url)
  if (!sheetCase || action !== '') return notFound(url)
  return Promise.resolve({
    success: true,
    data: structuredClone({ ...getPrivateEvent(sheetCase), ...getColumns(sheetCase) }),
  })
}

export const postSheetPreview = (url, data, { delayMs }) => {
  const getAnswer = SHEET_REQUESTS[url]
  if (getAnswer) return replyAfter(delayMs, () => ({ success: true, data: getAnswer(data) }))

  const { sheetCase, action } = parsePageUrl(url)
  if (sheetCase && action === 'sheet/sync') return replyAfter(delayMs, () => sync(sheetCase))
  if (sheetCase && action === 'close') return Promise.resolve({ success: true })
  return notFound(url)
}

export const patchSheetPreview = (url) => {
  const { sheetCase, action } = parsePageUrl(url)
  return sheetCase && (action === 'title' || action === 'search-placeholders')
    ? Promise.resolve({ success: true })
    : notFound(url)
}

export const putSheetPreview = (url, data, { delayMs }) => {
  const { sheetCase, action } = parsePageUrl(url)
  if (!sheetCase || action !== 'sheet') return notFound(url)
  return replyAfter(delayMs, () => relink(sheetCase, data))
}

export const getPublicSheetPreview = (url) => {
  const { sheetCase, action, searchParams } = parsePageUrl(url)
  if (!sheetCase) return notFound(url)

  const event = getEvent(sheetCase)
  const { searchColumns, searchPlaceholders, displayColumns } = getColumns(sheetCase)
  if (action === 'isActive') {
    return Promise.resolve({ success: true, data: { eventId: event.id, isActive: true } })
  }
  if (action === 'summary') {
    return Promise.resolve({
      success: true,
      data: {
        ...event,
        eventId: event.id,
        searchColumns: [...searchColumns],
        searchPlaceholders: { ...searchPlaceholders },
      },
    })
  }
  if (action !== 'search') return notFound(url)

  const answers = Object.fromEntries(
    [...searchColumns, ...displayColumns].map((column) => [column, FIRST_PERSON[column] ?? '']),
  )
  const isFound = searchColumns.every(
    (column) => searchParams.get(column)?.trim() === answers[column],
  )
  return Promise.resolve(
    isFound
      ? { isSuccess: true, data: { answers } }
      : { isSuccess: false, message: '해당 정보로 조회된 기록이 없습니다.' },
  )
}
