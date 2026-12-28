export const isLocalPreviewMode = import.meta.env?.DEV === true

export const LOCAL_PREVIEW_READ_ONLY_MESSAGE =
  '로컬 미리보기 모드에서는 서버 데이터를 생성하거나 삭제할 수 없습니다.'

const previewUser = {
  nickname: '로컬 미리보기',
  email: 'preview@hubspace.local',
  // 계정 메뉴의 '서비스 관리'와 /admin 화면을 볼 수 있게 한다.
  isAdmin: true,
}

// 서비스 관리 화면의 데이터는 이 파일에 두지 않는다. 이 파일은 모든 방문자가 받는 주 묶음에 들어간다.
// 운영 빌드에서는 isLocalPreviewMode 가 false 로 굳어 아래 import 와 데이터 파일이 함께 빠진다.
const isServiceAdminUrl = (url) => new URL(url, 'http://hubspace.local').pathname.startsWith('/v1/admin/')
const loadServiceAdminPreview = () =>
  isLocalPreviewMode
    ? import('./localPreviewServiceAdmin.js')
    : Promise.reject(new Error('서비스 관리 미리보기는 개발 모드에서만 쓸 수 있습니다.'))

// 오늘에서 days 일 떨어진 날의 서버 형식 시각(시간대 없는 'YYYY-MM-DDTHH:mm:ss').
// 언제 실행해도 자동 종료 예정일의 여유·임박·당일 상태를 같은 카드에서 볼 수 있게 날짜를 오늘 기준으로 만든다.
const daysFromToday = (days) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T09:00:00`
}

// count 는 FILE 의 명단 행 수, FORM 의 응답 수다. activeUntil 은 생성 30일 뒤의 자동 종료 예정 시각이다.
const previewEvents = [
  {
    id: 'preview-form-001',
    eventTitle: '여름 세미나 신청',
    eventType: 'FORM',
    isActive: true,
    createdAt: daysFromToday(-25),
    count: 128,
    viewCount: 128,
    // 종료 임박(7일 이내): 예정일을 강조한다
    activeUntil: daysFromToday(5),
    formUrl: 'https://forms.google.com/example-summer-seminar',
  },
  {
    id: 'preview-file-002',
    eventTitle: '장학금 선발 결과',
    eventType: 'FILE',
    isActive: true,
    createdAt: daysFromToday(0),
    count: 248,
    viewCount: 94,
    // 여유 있음: 강조하지 않는다
    activeUntil: daysFromToday(30),
    fileName: '2026 1학기 장학금 선발 결과.csv',
  },
  {
    id: 'preview-form-003',
    eventTitle: '프로젝트 멘토링 신청',
    eventType: 'FORM',
    isActive: false,
    createdAt: '2026-07-02T09:00:00.000Z',
    // 인원(count)이 빠진 예전 응답
    viewCount: 63,
    // 종료된 페이지라 예정일이 있어도 보여주지 않는다
    activeUntil: '2026-08-01T09:00:00',
    formUrl: 'https://forms.google.com/example-mentoring',
  },
  {
    id: 'preview-file-004',
    eventTitle: '콘퍼런스 참가자 안내',
    eventType: 'FILE',
    isActive: true,
    createdAt: daysFromToday(-30),
    count: 1032,
    viewCount: 211,
    // 종료 당일
    activeUntil: daysFromToday(0),
    fileName: '2026 하반기 국제 콘퍼런스 참가자 최종 안내 명단 (등록 마감 후 확정본, 좌석 배정 포함) v3.tsv',
  },
  {
    id: 'preview-form-005',
    eventTitle: '스터디 그룹 모집',
    eventType: 'FORM',
    isActive: true,
    createdAt: '2026-06-20T09:00:00.000Z',
    // 아직 응답이 없는 폼
    count: 0,
    viewCount: 47,
    // 자동 종료 예정 시각을 저장하기 전에 만든 이벤트
    activeUntil: null,
    formUrl: 'https://forms.google.com/example-study-group',
  },
  {
    id: 'preview-file-006',
    eventTitle: '워크숍 최종 선발자',
    eventType: 'FILE',
    isActive: false,
    createdAt: '2026-06-12T09:00:00.000Z',
    count: 37,
    viewCount: 176,
    activeUntil: null,
    // 파일명을 저장하기 전에 만든 이벤트
    fileName: null,
  },
]

// 종료된 이벤트 목록(/dashboard/closed) 확인용. 서버처럼 생성 최신순이고 시각에는 시간대가 없다.
// 복구할 수 있는 페이지(만료 전에 직접 종료), 관리자가 종료한 페이지, 복구 기한이 지난 페이지를 모두 담는다.
const previewClosedEvents = [
  {
    id: 'preview-closed-006',
    eventTitle: '미리배움터 신청',
    eventType: 'FORM',
    isActive: false,
    createdAt: daysFromToday(-12),
    closedAt: daysFromToday(-1),
    viewCount: 86,
    // 자동 종료 예정일이 남아 있어 복구할 수 있다
    activeUntil: daysFromToday(18),
    closedByAdmin: false,
    restorable: true,
    formUrl: 'https://forms.google.com/example-orientation',
  },
  {
    id: 'preview-closed-007',
    eventTitle: 'MT 참가 신청 확인',
    eventType: 'FILE',
    isActive: false,
    createdAt: daysFromToday(-15),
    closedAt: daysFromToday(-3),
    viewCount: 52,
    // 예정일이 남았어도 관리자가 종료한 페이지는 복구할 수 없다
    activeUntil: daysFromToday(15),
    closedByAdmin: true,
    restorable: false,
    fileName: 'MT 참가 신청자 명단.xlsx',
  },
  {
    id: 'preview-closed-001',
    eventTitle: '중간고사 간식 행사 수령 확인',
    eventType: 'FILE',
    isActive: false,
    createdAt: '2026-10-14T09:00:00',
    closedAt: '2026-10-24T18:20:00',
    viewCount: 128,
    activeUntil: '2026-11-13T09:00:00',
    closedByAdmin: false,
    restorable: false,
    fileName: '간식행사 신청자 명단.xlsx',
  },
  {
    id: 'preview-closed-002',
    eventTitle: '컴퓨터정보공학부 학생회비 납부 여부 조회',
    eventType: 'FILE',
    isActive: false,
    createdAt: '2026-09-01T10:00:00',
    closedAt: '2026-10-10T23:59:00',
    viewCount: 312,
    // 자동 종료 예정 시각을 저장하기 전에 만든 이벤트
    activeUntil: null,
    closedByAdmin: false,
    restorable: false,
    fileName: '2026학년도 1학기 컴퓨터정보공학부 학생회비 납부자 최종 명단 (환불자 제외, 9월 30일 기준) v2.csv',
  },
  {
    id: 'preview-closed-003',
    eventTitle: '2026 신입생 OT 조 배정 확인',
    eventType: 'FORM',
    isActive: false,
    createdAt: '2026-08-20T09:00:00',
    closedAt: '2026-09-05T12:00:00',
    viewCount: 1284,
    activeUntil: '2026-09-19T09:00:00',
    closedByAdmin: false,
    restorable: false,
    formUrl: 'https://forms.google.com/example-ot-group',
  },
  {
    id: 'preview-closed-004',
    eventTitle: '축제 부스 운영진 배정 조회',
    eventType: 'FORM',
    isActive: false,
    createdAt: '2026-05-02T09:00:00',
    closedAt: '2026-05-20T09:00:00',
    viewCount: 431,
    activeUntil: '2026-06-01T09:00:00',
    closedByAdmin: false,
    restorable: false,
    formUrl: 'https://forms.google.com/example-festival-booth',
  },
  {
    id: 'preview-closed-005',
    // 해가 바뀐 종료 이벤트(모바일 연도 묶음 머리 확인용)
    eventTitle: '2학기 MT 참가비 입금 확인',
    eventType: 'FILE',
    isActive: false,
    createdAt: '2025-11-28T09:00:00',
    closedAt: '2025-12-12T09:00:00',
    viewCount: 207,
    activeUntil: '2025-12-28T09:00:00',
    closedByAdmin: false,
    restorable: false,
    fileName: 'MT 참가자 입금 내역.csv',
  },
]

// 상세정보 화면 확인용 이벤트 상세. 실제 API 처럼 { success, data } 로 감싼다.
// 생성일·인원(count)·조회 수·자동 종료 예정 시각(activeUntil)·폼 주소는 위 목록의 값을 그대로 쓴다.
const previewFileDetails = {
  'preview-file-002': {
    searchColumns: ['이름', '학번'],
    displayColumns: ['합격 여부'],
  },
  'preview-file-004': {
    searchColumns: ['이름', '연락처', '소속'],
    displayColumns: [],
  },
  'preview-file-006': {
    searchColumns: ['이름', '수험번호'],
    displayColumns: ['결과', '안내 사항'],
  },
}

// 폼은 결과 표시 항목을 따로 고르지 않아 서버가 displayColumns 를 null 로 준다.
const previewFormDetails = {
  'preview-form-001': { searchColumns: ['이름', '학번'], displayColumns: null, closedAt: null },
  'preview-form-003': { searchColumns: ['이름', '학번'], displayColumns: null, closedAt: '2026-08-01T09:00:00' },
  'preview-form-005': { searchColumns: ['이름', '학번'], displayColumns: null, closedAt: null },
}

const previewFormAnswers = {
  이름: '조성찬',
  학번: '24',
  '신청 상태': '신청 완료',
}

const previewFileAnswers = {
  'preview-file-002': { 이름: '조성찬', 학번: '24', '합격 여부': '선발' },
  'preview-file-004': { 이름: '조성찬', 연락처: '010-1234-5678', 소속: '컴퓨터정보공학부' },
  'preview-file-006': { 이름: '조성찬', 수험번호: '2026001', 결과: '선발', '안내 사항': '신분증을 지참해주세요.' },
}

// 구글 시트로 만든 페이지. '시트 내용 반영'의 답을 페이지 ID(preview-sheet-<name>)로 고른다.
// 평소 목록에는 success 와 issues 만 있고, /dashboard?sheetPreview=all 로 열면 나머지 카드도 목록에 더해진다.
// 상세와 공개 조회는 목록에 없는 페이지도 된다. 연결된 스프레드시트의 ID 는 preview-spreadsheet-<name> 이다.
//
// name               | 반영의 답                                              | 시안
// success            | 250명 반영                                             | 1-01
// issues             | 반영하고, 확인할 행이 있음(빈 행 2개, 겹친 묶음 1개)   | 1-03
// many-issues        | 반영하고, 확인할 행이 많음(빈 행 36개, 겹친 묶음 6개)  | 1-16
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
const serverError = (status, errorCode, errorMessage) => ({
  status,
  data: { success: false, error: { errorCode, errorMessage } },
})
const NO_RESPONSE = {}
const PREVIEW_SPREADSHEET_NAME = '2026-2 학생회비 납부 명단'
const SHEET_NOT_FOUND = serverError(
  404,
  'SHEET-404',
  '시트를 열 수 없습니다. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없습니다.',
)
const SHEET_TAB_NOT_FOUND = serverError(404, 'SHEET-404-TAB', '시트에서 탭을 찾을 수 없습니다.')

// 서버처럼 빈 행과 겹친 묶음은 개수와 함께 10개까지만 준다.
const rowIssues = (missingRowNumbers, duplicateGroups) => ({
  missingRowCount: missingRowNumbers.length,
  missingColumns: missingRowNumbers.length > 0 ? ['학번'] : [],
  missingRows: missingRowNumbers.slice(0, 10).map((rowNumber) => ({ rowNumber, columns: ['학번'] })),
  duplicateGroupCount: duplicateGroups.length,
  duplicateGroups: duplicateGroups.slice(0, 10).map((rowNumbers) => ({ rowNumbers })),
})

// 시트 첫 사람의 값. 항목 순서는 시트의 1행과 같고, 공개 조회의 답으로도 쓴다.
const previewSheetPerson = {
  이름: '조성찬',
  학번: '24',
  전화번호: '010-1234-5678',
  '납부 여부': '납부',
  납부일: '2026-12-03',
  '납부 금액': '30,000원',
}

const getPreviewRoster = (header = Object.keys(previewSheetPerson)) => {
  const names = ['조성찬', '김하늘', '이도윤', '박서연', '최지우']
  const [, , ...values] = Object.values(previewSheetPerson)
  return [
    header,
    ...Array.from({ length: 248 }, (_, i) => [names[i % names.length], String(24 + i), ...values]),
  ]
}

// 빈 탭(2-12)과 1행에 표 제목이 있는 탭(2-09)을 함께 둔다.
const getPreviewTabs = (rosterTab) => [
  { sheetId: 0, title: '납부 확인', rows: getPreviewRoster(), ...rosterTab },
  { sheetId: 1, title: '환불 요청', rows: [] },
  {
    sheetId: 2,
    title: '회비 사용 내역',
    rows: [['2026-2 학생회비 사용 내역'], [], ['날짜', '내용', '금액'], ['2026-10-02', 'MT 버스 대절', '900,000원']],
  },
]

// failure      : 반영의 답. 없으면 성공한다.
// isUnreadable : 시트를 읽는 것부터 실패한다. 탭 목록과 탭의 내용을 읽을 때도 같은 답을 준다.
// isSaveFailure: 시트와 관계없이 저장에서 난 실패. 다른 시트로 다시 골라도 같은 답을 준다.
// isSavedAnyway: 답은 못 받았지만 저장은 끝났다.
// getTabs      : 시트의 지금 탭. 없으면 getPreviewTabs() 다.
//
// 바로 만들어 두지 않고 부를 때 만든다. 배열을 만들며 부르는 함수가 있으면 번들러가 지우지 못해 운영 묶음에 남는다.
const getPreviewSheetCases = () => [
  { name: 'success', eventTitle: '학생회비 납부 여부 조회' },
  {
    name: 'issues',
    eventTitle: '2026-2 MT 신청 확인',
    spreadsheetName: '2026-2 MT 신청자 명단',
    tabTitle: '신청자',
    issues: rowIssues([17, 42], [[8, 31]]),
    getTabs: () => [{ sheetId: 0, title: '신청자', rows: getPreviewRoster() }],
  },
  {
    name: 'many-issues',
    eventTitle: '1-16 확인할 행이 많음',
    issues: rowIssues(
      [17, 42, ...Array.from({ length: 34 }, (_, i) => 100 + i)],
      [
        [8, 31],
        [15, 77],
        [21, 64],
        [27, 90],
        [33, 58],
        [46, 83],
      ],
    ),
  },
  {
    name: 'column-missing',
    eventTitle: '1-04 항목 이름이 시트에 없음',
    failure: serverError(400, 'EVENT-400', '시트의 1행에서 ‘납부 여부’ 항목을 찾을 수 없어요.'),
    getTabs: () =>
      getPreviewTabs({
        rows: getPreviewRoster(['이름', '학번', '전화번호', '납부 확인', '납부일', '납부 금액']),
      }),
  },
  {
    name: 'tab-missing',
    eventTitle: '1-05 탭이 시트에 없음',
    failure: SHEET_TAB_NOT_FOUND,
    getTabs: () => getPreviewTabs({ sheetId: 3, title: '12월 납부 확인' }),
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
      getPreviewTabs({ rows: getPreviewRoster(['이름', '학번', '', '납부 여부', '납부일', '납부 금액']) }),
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
    failure: serverError(502, 'GOOGLE-500', 'Google API 호출 중 오류가 발생하였습니다.'),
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
]

const findSheetCase = (eventId) =>
  getPreviewSheetCases().find(({ name }) => eventId === `preview-sheet-${name}`)

// 반영하거나 다시 골라서 바뀐 값. 새로고침하면 처음 상태로 돌아간다.
const previewSheetChanges = new Map()
const previewSheetColumns = new Map()

const getPreviewSheetEvent = ({ name, eventTitle, spreadsheetName, tabTitle }) => ({
  id: `preview-sheet-${name}`,
  eventTitle,
  eventType: 'FILE',
  isActive: true,
  createdAt: daysFromToday(-4),
  count: 248,
  viewCount: 94,
  activeUntil: daysFromToday(26),
  fileName: spreadsheetName ?? PREVIEW_SPREADSHEET_NAME,
  sheetSpreadsheetId: `preview-spreadsheet-${name}`,
  sheetTabId: 0,
  sheetTabName: tabTitle ?? '납부 확인',
  sheetSyncedAt: `${daysFromToday(-4).slice(0, 10)}T18:05:00`,
  ...previewSheetChanges.get(name),
})

const getPreviewSheetColumns = (eventId) => {
  const sheetCase = findSheetCase(eventId)
  return (
    sheetCase &&
    (previewSheetColumns.get(sheetCase.name) ?? {
      searchColumns: ['이름', '학번'],
      displayColumns: ['납부 여부', '납부일', '납부 금액'],
    })
  )
}

const getPreviewSheetAnswers = (eventId) => {
  const { searchColumns, displayColumns } = getPreviewSheetColumns(eventId)
  return Object.fromEntries(
    [...searchColumns, ...displayColumns].map((column) => [column, previewSheetPerson[column] ?? '']),
  )
}

// 실제 서버의 실패처럼 axios 오류 모양으로 만든다. createApiClient 처럼 success: false 인 본문의 문구만 오류 문구로 옮긴다.
const createPreviewError = ({ status, data }) =>
  status
    ? Object.assign(
        new Error(data.error?.errorMessage ?? `Request failed with status code ${status}`),
        { isAxiosError: true, response: { status, data } },
      )
    : Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' })

const readPreviewSpreadsheet = (spreadsheetId) => {
  const sheetCase = getPreviewSheetCases().find(
    ({ name }) => spreadsheetId === `preview-spreadsheet-${name}`,
  )
  if (!sheetCase) throw createPreviewError(SHEET_NOT_FOUND)
  if (sheetCase.isUnreadable) throw createPreviewError(sheetCase.failure)

  return {
    spreadsheetName: sheetCase.spreadsheetName ?? PREVIEW_SPREADSHEET_NAME,
    tabs: sheetCase.getTabs?.() ?? getPreviewTabs(),
  }
}

const readPreviewTab = (spreadsheetId, sheetId) => {
  const { spreadsheetName, tabs } = readPreviewSpreadsheet(spreadsheetId)
  const tab = tabs.find((item) => item.sheetId === sheetId)
  if (!tab) throw createPreviewError(SHEET_TAB_NOT_FOUND)

  return { spreadsheetName, tabTitle: tab.title, rows: tab.rows }
}

const savePreviewSheet = (sheetCase, change) => {
  previewSheetChanges.set(sheetCase.name, {
    ...previewSheetChanges.get(sheetCase.name),
    ...change,
    sheetSyncedAt: `${daysFromToday(0).slice(0, 10)}T${new Date().toTimeString().slice(0, 8)}`,
  })
  const event = getPreviewSheetEvent(sheetCase)
  return {
    success: true,
    data: {
      eventId: event.id,
      rowCount: event.count,
      sheetSyncedAt: event.sheetSyncedAt,
      fileName: event.fileName,
      sheetTabName: event.sheetTabName,
      ...(sheetCase.issues ?? rowIssues([], [])),
    },
  }
}

const syncPreviewSheet = (sheetCase) => {
  const change = { count: 250 }
  if (!sheetCase.failure) return savePreviewSheet(sheetCase, change)

  // 먼저 끝난 다른 반영(409)이나 답을 못 받은 이 반영이 명단과 반영 시각을 바꿔 두었다.
  if (sheetCase.failure.status === 409 || sheetCase.isSavedAnyway) savePreviewSheet(sheetCase, change)
  throw createPreviewError(sheetCase.failure)
}

const relinkPreviewSheet = (sheetCase, { spreadsheetId, sheetId, searchColumns, displayColumns }) => {
  const { spreadsheetName, tabTitle, rows } = readPreviewTab(spreadsheetId, sheetId)
  // 먼저 끝난 다른 반영이 반영 시각만 바꿔 두었다. 고른 시트로는 바뀌지 않는다.
  if (sheetCase.failure?.status === 409) savePreviewSheet(sheetCase, {})
  if (sheetCase.isSaveFailure && !sheetCase.isSavedAnyway) throw createPreviewError(sheetCase.failure)

  previewSheetColumns.set(sheetCase.name, { searchColumns, displayColumns })
  const result = savePreviewSheet(sheetCase, {
    count: rows.length - 1,
    fileName: spreadsheetName,
    sheetSpreadsheetId: spreadsheetId,
    sheetTabId: sheetId,
    sheetTabName: tabTitle,
  })
  if (sheetCase.isSavedAnyway) throw createPreviewError(sheetCase.failure)
  return result
}

const previewSheetReads = {
  '/v1/sheets/picker-token': () => ({
    accessToken: 'preview-picker-token',
    expiresInSeconds: 3599,
    appId: 'preview',
    apiKey: null,
  }),
  '/v1/sheets/tabs': ({ spreadsheetId }) => {
    const { spreadsheetName, tabs } = readPreviewSpreadsheet(spreadsheetId)
    return { spreadsheetName, tabs: tabs.map(({ sheetId, title }) => ({ sheetId, title })) }
  },
  '/v1/sheets/rows': ({ spreadsheetId, sheetId }) => readPreviewTab(spreadsheetId, sheetId),
}

const replyAfter = (delayMs, reply) =>
  new Promise((resolve) => setTimeout(resolve, delayMs)).then(reply)

const findPreviewEvent = (eventId) => {
  const sheetCase = findSheetCase(eventId)
  return sheetCase
    ? getPreviewSheetEvent(sheetCase)
    : previewEvents.find((item) => item.id === eventId)
}

// 진행 중 목록. search 는 화면 주소의 쿼리 문자열이다.
export const getLocalPreviewEvents = (search = '') => {
  const isAll = new URLSearchParams(search).get('sheetPreview') === 'all'
  const sheetCases = isAll ? getPreviewSheetCases() : getPreviewSheetCases().slice(0, 2)
  return [...sheetCases.map(getPreviewSheetEvent), ...previewEvents.map((event) => ({ ...event }))]
}

const getPreviewEventDetail = (eventId) => {
  const event = findPreviewEvent(eventId)
  const detail =
    previewFileDetails[eventId] ?? previewFormDetails[eventId] ?? getPreviewSheetColumns(eventId)
  if (!event || !detail) return null

  return { success: true, data: structuredClone({ ...event, ...detail }) }
}

export const getLocalPreviewPrivateGet = (url) => {
  if (url === '/user') {
    return Promise.resolve({ ...previewUser })
  }

  if (isServiceAdminUrl(url)) {
    return loadServiceAdminPreview().then(({ getServiceAdminPreview }) => getServiceAdminPreview(url))
  }

  if (url === '/v1/events') {
    const events = getLocalPreviewEvents(globalThis.location?.search)
    return Promise.resolve({ count: events.length, events })
  }

  if (url === '/v1/events/closed') {
    return Promise.resolve({
      count: previewClosedEvents.length,
      events: previewClosedEvents.map((event) => ({ ...event })),
    })
  }

  const eventDetail = getPreviewEventDetail(url.replace('/v1/events/', ''))
  if (url.startsWith('/v1/events/') && eventDetail) {
    return Promise.resolve(eventDetail)
  }

  return Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
}

// 이벤트 생성 로딩 애니메이션의 반복 구간이 한 번은 보이는 길이
export const LOCAL_PREVIEW_CREATE_DELAY_MS = 1500

// 이벤트 생성 응답. FORM 은 첫 샘플 이벤트의 폼 주소를 돌려줘 대시보드가 그 카드를 강조한다.
const previewCreateResponses = {
  '/v1/events/file': { success: true, data: {} },
  '/v1/events/sheet': { success: true, data: {} },
  '/v1/events/form': { success: true, data: { formUrl: previewEvents[0].formUrl } },
}

// 이벤트 종료·복구, 이벤트 생성, 서비스 관리의 조치 확인용. 샘플 데이터는 바꾸지 않아, 새로고침하면 처음 상태로 돌아간다.
// data 는 요청 본문이 결과를 정하는 서비스 관리와 시트 읽기가 쓰고, config 는 제한 시간이 결과를 정하는 서비스 관리만 쓴다.
export const getLocalPreviewPrivatePost = (
  url,
  data,
  config,
  { delayMs = LOCAL_PREVIEW_CREATE_DELAY_MS } = {},
) => {
  if (isServiceAdminUrl(url)) {
    return loadServiceAdminPreview().then(({ postServiceAdminPreview }) =>
      postServiceAdminPreview(url, data, config),
    )
  }

  const createResponse = previewCreateResponses[url]
  if (createResponse) {
    return new Promise((resolve) => setTimeout(() => resolve(structuredClone(createResponse)), delayMs))
  }

  const readSheet = previewSheetReads[url]
  if (readSheet) {
    return replyAfter(delayMs, () => ({ success: true, data: readSheet(data) }))
  }

  const sheetCase = findSheetCase(url.match(/^\/v1\/events\/([^/]+)\/sheet\/sync$/)?.[1])
  if (sheetCase) {
    return replyAfter(delayMs, () => syncPreviewSheet(sheetCase))
  }

  const match = url.match(/^\/v1\/events\/([^/]+)\/close$/)
  if (match && findPreviewEvent(match[1])) {
    return Promise.resolve({ success: true })
  }

  const restoreMatch = url.match(/^\/v1\/events\/([^/]+)\/restore$/)
  if (restoreMatch && previewClosedEvents.some((event) => event.id === restoreMatch[1] && event.restorable)) {
    return Promise.resolve({ success: true })
  }

  return Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
}

export const getLocalPreviewPrivatePatch = (url) => {
  const match = url.match(/^\/v1\/events\/([^/]+)\/title$/)
  if (match && findPreviewEvent(match[1])) {
    return Promise.resolve({ success: true })
  }

  return Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
}

export const getLocalPreviewPrivatePut = (
  url,
  data,
  { delayMs = LOCAL_PREVIEW_CREATE_DELAY_MS } = {},
) => {
  const sheetCase = findSheetCase(url.match(/^\/v1\/events\/([^/]+)\/sheet$/)?.[1])
  if (sheetCase) {
    return replyAfter(delayMs, () => relinkPreviewSheet(sheetCase, data))
  }

  const match = url.match(/^\/v1\/events\/([^/]+)\/file$/)
  if (
    match &&
    previewEvents.some(
      (event) => event.id === match[1] && event.eventType === 'FILE' && event.isActive === true,
    )
  ) {
    return Promise.resolve({ success: true, data: { eventId: match[1] } })
  }

  return Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
}

export const getLocalPreviewPublicGet = (url) => {
  const request = new URL(url, 'http://hubspace.local')
  const match = request.pathname.match(/^\/v1\/events\/([^/]+)\/(summary|search|isActive)$/)
  if (!match) {
    return Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
  }

  const [, eventId, endpoint] = match
  if (eventId === 'preview-not-found') {
    if (endpoint === 'isActive') {
      return Promise.resolve({ success: true, data: { eventId, isActive: false } })
    }
    return Promise.resolve({
      success: false,
      error: { errorCode: 'EVENT-404', errorMessage: '조회 페이지가 존재하지 않습니다.' },
    })
  }

  const event =
    findPreviewEvent(eventId) ??
    previewClosedEvents.find((item) => item.id === eventId)
  if (!event) {
    return Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
  }

  if (endpoint === 'isActive') {
    return Promise.resolve({ success: true, data: { eventId: event.id, isActive: event.isActive === true } })
  }

  if (event.isActive !== true) {
    return Promise.resolve({
      success: false,
      error: { errorCode: 'EVENT-410', errorMessage: '종료된 조회 페이지입니다.' },
    })
  }

  const searchColumns = [
    ...((previewFileDetails[event.id] ?? previewFormDetails[event.id] ?? getPreviewSheetColumns(event.id))
      ?.searchColumns ?? ['이름', '학번']),
  ]
  if (endpoint === 'summary') {
    // 실제 서버 응답(SearchColumnsAndEventId)처럼 eventId 를 담는다
    return Promise.resolve({ success: true, data: { ...event, eventId: event.id, searchColumns } })
  }

  const answers =
    event.eventType === 'FORM'
      ? previewFormAnswers
      : (previewFileAnswers[event.id] ?? getPreviewSheetAnswers(event.id))
  const found = searchColumns.every((column) => request.searchParams.get(column)?.trim() === answers[column])
  return Promise.resolve(
    found
      ? { isSuccess: true, data: { answers: { ...answers } } }
      : { isSuccess: false, message: '해당 정보로 조회된 기록이 없습니다.' },
  )
}
