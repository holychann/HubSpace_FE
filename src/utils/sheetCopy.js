// 구글 시트 연결 화면의 문구. Figma 'A안 확정 시안'의 번호 프레임에서 글자로 읽어 옮겼다(2026-12-28).
// 주석의 번호는 프레임 번호다. '확정'이라고 적은 것은 시안에 없거나 시안과 달라 사용자가 따로 정한 문구다.
// 줄바꿈은 옮기지 않는다. 한 자리에 문장이 둘이면 따로 둔다.
// 지금 부품이 이미 가진 문구(조회 항목 고르기, 미리보기의 표, 저장과 취소 버튼 등)는 여기에 두지 않는다.
// 반영 실패 가운데 내용 오류(EVENT-400, 1-04 와 1-08)의 사유는 서버의 문구를 그대로 보여 준다.

// 반영과 다시 고르기, 만들기가 함께 쓴다. 확정
const TOO_LARGE = '시트가 너무 커서 읽을 수 없어요. (10MB 초과)'

// 대시보드 카드와 상세정보의 시트 줄
export const SHEET_ROW_COPY = {
  badge: '시트',
  // time 은 '12.24 18:05'
  syncedAt: (time) => `${time} 반영`,
  sync: '시트 내용 반영',
  // 1-18
  syncing: '반영 중',
  // 시안에 없다. 확정(2026-12-30). 반영이 끝난 뒤 30초 동안 꺼진 버튼에 적는다. remaining 은 '30초'
  syncCooldown: (remaining) => `다시 반영 (${remaining})`,
  // 시안에 없다. 화면 낭독기만 읽는 그동안의 버튼 이름이다. 초마다 바뀌는 글자를 이름으로 두면
  // 버튼에 포커스가 있는 동안 매초 읽는 낭독기가 있다
  syncCooldownLabel: '잠시 뒤 다시 반영',
  open: '시트 열기',
  // 시안에 없다. 화면 낭독기만 읽는 시트 링크의 이름이다. 보이는 글자(open)를 그대로 담는다
  openLabel: (name) => `'${name}' 시트 열기 (새 탭)`,
}

// 만든 직후 대시보드 카드의 말풍선. 시안에 없다. 확정
// 만들 때 이미 반영됐다는 말을 제목에 둔다. 빠지면 만든 뒤 버튼을 꼭 눌러야 하는 것으로 읽힌다
export const SHEET_CREATED_COPY = {
  title: '지금 시트 내용은 이미 반영됐어요',
  // 줄이 나뉠 때 버튼 이름이 쪼개지지 않게 이름 안은 줄바꿈 없는 공백(\u00a0)으로 띄운다
  description: '나중에 시트를 고치면 ‘시트\u00a0내용\u00a0반영’을 눌러주세요.',
}

// 반영 결과 안내(1-01~1-26). title 아래에 나머지 문장을 놓는다. issues 의 문장은 항목 고르기 칸도 함께 쓴다(rowIssueText.js).
export const SHEET_SYNC_COPY = {
  // 1-18
  syncing: {
    title: '시트 내용을 반영하고 있어요',
    description: '끝날 때까지 신청자에게는 지금 명단이 조회돼요.',
  },
  // 1-01
  success: (count) => `${count}명 반영했어요`,
  // 시안에 없다. 확정(2026-12-29). 시트를 고치지 않고 다시 눌러 명단을 새로 저장하지 않았을 때
  sameContent: {
    title: '시트에 바뀐 내용이 없어요',
    description: (count) => `명단은 ${count}명 그대로예요.`,
  },
  // 시안에 없다. 확정(2026-12-29). 이 화면이 모르는 사이에 반영돼 서버가 받지 않았을 때. 실패가 아니다.
  // 남은 시간은 버튼(SHEET_ROW_COPY.syncCooldown)에만 적는다
  cooldown: { title: '방금 반영했어요' },
  // 1-12. 답을 받지 못해 확인할 행이 있는지 모를 때
  issuesUnknown: '확인할 행이 있는지는 다시 반영하면 볼 수 있어요.',
  // 1-03, 1-16
  issues: {
    title: '확인할 행이 있어요',
    // rows 는 '17행, 42행', columns 는 조사까지 붙인 항목 이름('학번이')
    missing: (rows, columns) => `${rows}은 ${columns} 비어 있어 조회할 수 없어요.`,
    duplicate: (rows) => `${rows}은 조회 정보가 서로 같아요.`,
    // 다 적지 않고 줄일 때 rows 자리에 넣는다. 1-16, 겹친 묶음 하나의 행이 많을 때는 확정
    manyRows: (rows, count) => `${rows} 등 ${count}개 행`,
    manyGroups: (rows, count) => `${rows} 외 ${count}곳`,
    // 확정. 빠진 행에서 비어 있는 항목이 여러 가지면 항목 이름 대신 쓴다
    mixedColumn: '조회 항목',
  },
  // 1-04~1-08, 1-10
  failed: {
    title: '시트 내용을 반영하지 못했어요',
    // 1-05
    tabMissing: (tabName) => `시트에서 ‘${tabName}’ 탭을 찾을 수 없어요.`,
    // 1-06
    notFound: '시트를 열 수 없어요. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없게 됐어요.',
    // 1-07
    reconnect: 'Google 연결이 끊겨 시트를 읽지 못했어요.',
    // 1-10
    googleError: 'Google에서 시트를 읽어 오지 못했어요.',
    // 확정한 문구(SHEET_READ_ERROR_COPY.officeFile)의 첫 문장. 반영 안내에는 고치는 방법을 적지 않는다
    officeFile: '엑셀 파일은 연결할 수 없어요.',
    tooLarge: TOO_LARGE,
    // 사유 뒤에 붙는 마지막 문장
    stillServing: (time) => `신청자에게는 ${time}에 반영한 명단이 그대로 조회돼요.`,
  },
  // 1-09
  conflict: {
    title: '다른 반영이 먼저 끝났어요',
    description: '신청자에게는 먼저 끝난 반영의 명단이 조회돼요.',
    refresh: '최신 정보 불러오기',
  },
  // 1-11
  unknown: {
    title: '반영됐는지 아직 확인하지 못했어요',
    description: '응답이 끊겼지만 반영은 계속되고 있을 수 있어요.',
    guide: '다시 누르기 전에 반영 시각이 바뀌었는지 확인해주세요.',
    check: '반영 시각 확인',
    checking: '확인하는 중',
  },
  // 1-13
  unchanged: {
    title: '아직 반영 시각이 바뀌지 않았어요',
    description: '반영이 계속되고 있을 수 있어요.',
    // remaining 은 '40초', 60초 이상이면 '1분 20초'
    retryAfter: (remaining) => `${remaining} 뒤부터 ‘시트 내용 반영’을 다시 누를 수 있어요.`,
  },
  // 1-14
  reenabled: {
    title: '이제 다시 반영할 수 있어요',
    description: (time) => `2분이 지나도 반영 시각이 ${time} 그대로예요.`,
    guide: '‘시트 내용 반영’을 다시 눌러주세요.',
  },
  // 상세정보에서 다시 고르는 중의 1-13, 1-14. 그때 화면에 있는 버튼은 '저장'이다.
  // 시안에 없다. 확정
  relinking: {
    retryAfter: (remaining) => `${remaining} 뒤부터 다시 저장할 수 있어요.`,
    reenabledTitle: '이제 다시 저장할 수 있어요',
    reenabledGuide: '‘저장’을 다시 눌러주세요.',
  },
  // 시안에 없다. 화면 낭독기만 읽는 닫기 버튼(X)의 이름이고, 다른 창의 닫기와 같다
  dismissLabel: '닫기',
}

// Google 권한을 다시 허용하러 가는 링크(1-07, 2-14)
export const GOOGLE_PERMISSION_LINK = 'Google 권한 허용하기'

// 시트와 탭 고르기(2-01~2-28, 3-02~3-13)
export const SHEET_SOURCE_COPY = {
  title: 'Google 시트',
  // 다시 고르기에서 연결된 시트를 열 수 없을 때만 제목 옆에 둔다
  pickSheetFirst: '먼저 시트를 골라주세요',
  // 데스크톱은 제목 옆, 모바일은 탭 목록의 제목
  pickTab: '조회에 쓸 탭을 골라주세요',
  empty: '아직 고른 시트가 없어요',
  pickSheet: '시트 선택',
  changeSheet: '시트 바꾸기',
  changeSheetMobile: '바꾸기',
  // 데스크톱의 탭 버튼 앞 이름표
  tabLabel: '탭',
  changeTabMobile: '탭 바꾸기',
  // 탭이 7개부터 앞의 5개만 보이고 나머지를 접는다
  moreTabs: (count) => `나머지 ${count}개 탭 보기`,
  loadingTabs: '탭을 읽는 중이에요',
  loadingRows: '명단을 읽는 중이에요',
  rowCount: (count) => `명단 ${count}명`,
  reload: '다시 읽기',
}

// 구글 파일 선택 창의 제목과 두 보기 이름. 시안에 없다. 확정
export const SHEET_PICKER_COPY = {
  title: '시트 선택',
  // 이 보기는 소유자로 거르지 않으므로 '내 시트'라고 하지 않는다
  allSheets: '모든 시트',
  sharedSheets: '공유받은 시트',
}

// 시트를 읽지 못했거나 읽은 내용을 쓸 수 없을 때(2-09~2-14)
export const SHEET_READ_ERROR_COPY = {
  // 2-09
  titleRow: '1행의 표 제목을 지워 주세요.',
  // 2-10, 2-11 의 화면에는 csvDatasetParser.js 의 문구가 나온다. 여기와 글자가 같은지는 sheetDataset.test.js 가 본다
  // 2-10. column 은 1부터 센 열 번호
  emptyHeader: (column) => `1행(헤더): ${column}번째 열의 이름이 비어 있습니다.`,
  // 2-11
  tooManyRows: '명단은 최대 30,000행까지 올릴 수 있습니다.',
  // 2-12
  emptyTab: (tabName) => `‘${tabName}’ 탭에 내용이 없습니다. 명단이 있는 탭을 골라 주세요.`,
  // 시안에 없다. 서버가 반영할 때 주는 문구(FileDatasetParser#parseSheet)와 글자까지 같게 둔다
  emptyFirstRow: '1행(헤더)이 비어 있습니다. 1행에 항목 이름을 적어 주세요.',
  // 2-13
  notFound:
    '시트를 읽을 수 없습니다. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없습니다. 다른 시트를 골라 주세요.',
  // 2-14
  reconnect: 'Google 연결이 끊겨 시트를 읽을 수 없습니다. Google 권한을 허용해 주세요.',
  // 확정. 반영과 다시 고르기에서도 쓴다
  officeFile:
    '엑셀 파일은 연결할 수 없어요. Google 스프레드시트로 저장한 뒤 다시 고르거나 ‘파일로 만들기’를 이용해주세요.',
  tooLarge: TOO_LARGE,
  // 아래 문구는 시안에 없다. 확정
  // 구글 오류나 응답 없음
  retry: 'Google에서 시트를 읽어 오지 못했습니다. 잠시 후 다시 읽어 주세요.',
  // 만들다가 난 구글 오류. '페이지 생성' 버튼 위에 남는다. 그때 화면에는 '다시 읽기'가 없다. 확정(2026-12-30)
  // 줄이 나뉠 때 버튼 이름이 쪼개지지 않게 이름 안은 줄바꿈 없는 공백(\u00a0)으로 띄운다
  createRetry:
    'Google에서 시트를 읽어 오지 못했습니다. 잠시 후 ‘페이지\u00a0생성’을 다시 눌러 주세요.',
  tabMissing: (tabName) => `시트에서 ‘${tabName}’ 탭을 찾을 수 없습니다. 탭을 다시 골라 주세요.`,
  // 탭을 모두 숨긴 시트. 서버는 보이는 탭만 준다. 확정(2026-12-30)
  noVisibleTabs:
    '보이는 탭이 없습니다. 시트에서 탭 숨기기를 해제하거나 다른 시트를 골라 주세요.',
  // 구글 파일 선택 창을 불러오지 못했을 때
  picker: 'Google 파일 선택 창을 열지 못했습니다. 잠시 후 다시 시도해 주세요.',
  // 권한 안내 창(GooglePermissionModal)의 제목과 같은 말. 서버의 GOOGLE-403 문구는 폼 만들기의 말이라 쓰지 않는다
  permission: 'Google 권한이 필요합니다.',
}

// 시트 미리보기 영역
export const SHEET_PREVIEW_COPY = {
  title: '시트 미리보기',
  description: '고른 탭의 헤더와 상위 5개 행을 바로 확인할 수 있습니다.',
  // 파일 이름 자리
  source: (spreadsheetName, tabName) => `${spreadsheetName} / ${tabName}`,
  // 2-01
  noSheet: {
    title: '시트를 먼저 골라주세요',
    description: '시트를 고르면 이 영역에 데이터 미리보기가 표시됩니다.',
  },
  // 2-03
  noTab: {
    title: '탭을 먼저 골라주세요',
    description: '탭을 고르면 이 영역에 데이터 미리보기가 표시됩니다.',
  },
  // 화면 번호가 없다. 확정(2026-12-30). SHEET_READ_ERROR_COPY.noVisibleTabs 와 함께 보인다
  noVisibleTabs: {
    title: '보이는 탭이 없습니다',
    description:
      '시트에서 탭 숨기기를 해제하고 ‘다시 읽기’를 누르면 이 영역에 데이터 미리보기가 표시됩니다.',
  },
  // 2-02, 2-04
  loading: { title: '시트를 읽는 중입니다', description: '잠시만 기다려 주세요.' },
  // 2-09
  failed: {
    title: '시트 내용을 읽지 못했습니다',
    description: '시트를 고치고 ‘다시 읽기’를 누르면 이 영역에 데이터 미리보기가 표시됩니다.',
  },
}

// 만들기 화면(2-01~2-30)
export const SHEET_CREATE_COPY = {
  pageTitle: '새 조회 페이지 생성 - SHEET',
  // 권한을 허용하고 돌아왔을 때. 폼 만들기 문구의 첫 문장이다
  permissionConfirmed: 'Google 권한 설정을 확인했습니다.',
  // '페이지 생성' 버튼 위 안내 '확인해주세요'의 항목. CreateNotice 의 items 로 넘긴다.
  // 시안(2-29, 2-30)의 6개를 3개로 줄였다. 확정(2026-12-30)
  noticeItems: [
    {
      title: '시트를 고친 뒤 ‘시트 내용 반영’을 눌러야 조회 결과가 바뀌어요',
      description:
        '시트를 고쳐도 조회 결과는 저절로 바뀌지 않습니다. 내 조회 페이지에서 ‘시트 내용 반영’을 누르면 그때의 시트 내용으로 바뀝니다.',
    },
    {
      title: '시트는 읽기만 하고, 선택한 항목만 저장해요',
      description:
        '시트의 내용과 공유 설정은 바뀌지 않습니다. 고른 탭의 1행을 항목 이름으로, 그 아래 행을 명단으로 읽고, 숨긴 행과 필터로 가린 행도 함께 반영합니다. 조회에 사용할 항목과 결과에 표시할 항목만 저장되고, 선택하지 않은 항목은 저장되지 않습니다.',
    },
    {
      title: '페이지를 만들고 30일 후에 자동으로 종료돼요',
      description:
        '만료일이 지나면 조회가 자동으로 종료되며, 종료된 페이지는 종료된 페이지 목록에서 확인할 수 있습니다.',
    },
  ],
}

// 상세정보 화면(3-01~3-18)
export const SHEET_DETAIL_COPY = {
  pageTitle: '조회 페이지 상세정보 - SHEET',
  relinkGuide: '시트나 탭, 조회 항목을 바꾸려면 다시 골라주세요',
  relink: '다시 고르기',
  cancelRelink: '다시 고르기 취소',
  // 3-02
  saveGuide: '저장하면 시트 내용이 바로 반영돼요.',
  // 3-05
  tabMissing: {
    title: (tabName) => `‘${tabName}’ 탭이 시트에 없어요`,
    description: '지금 시트에 있는 탭 중에서 다시 골라주세요.',
  },
  // 3-06
  notFound: {
    title: '시트를 열 수 없어요',
    description: '시트가 삭제됐거나 이 Google 계정으로 볼 수 없게 됐어요. 시트를 다시 골라주세요.',
  },
  // 3-07
  columnMissing: {
    title: (column) => `‘${column}’ 항목이 시트에 없어요`,
    description: '지금 시트에 있는 항목으로 다시 골라주세요. 저장하면 바로 반영돼요.',
  },
  // 화면 번호가 없다. 확정(2026-12-30). 다시 고른 탭이나 시트에 없어 빠진 표시 항목. columns 는 '배정 조’, ‘비고'
  displayDropped: {
    tab: (columns) => `새 탭에 ‘${columns}’ 항목이 없어 표시 항목에서 빠졌어요.`,
    sheet: (columns) => `새 시트에 ‘${columns}’ 항목이 없어 표시 항목에서 빠졌어요.`,
    // 확인 창의 요약 상자
    summaryLabel: '빠지는 항목',
  },
  // 3-17, 3-18
  replaceConfirm: {
    title: '시트를 변경할까요?',
    message: (spreadsheetName, tabName) =>
      `‘${spreadsheetName}’의 ‘${tabName}’ 탭으로 기존 명단 전체가 교체됩니다. 페이지 ID와 조회 링크는 유지됩니다.`,
    cancel: '취소',
    confirm: '변경',
  },
  // 아래 다섯은 시안에 없다. 확정
  // 시트는 그대로 두고 탭만 바꿀 때
  replaceTabConfirm: {
    title: '탭을 변경할까요?',
    message: (tabName) =>
      `‘${tabName}’ 탭으로 기존 명단 전체가 교체됩니다. 페이지 ID와 조회 링크는 유지됩니다.`,
    cancel: '취소',
    confirm: '변경',
  },
  // 페이지 이름도 함께 바꿀 때. 본문은 위 두 문구 앞에 lead 를 붙인다
  replaceWithTitleConfirm: {
    title: '변경 사항을 저장할까요?',
    lead: '페이지 이름 변경과 함께',
    confirm: '저장',
  },
  // Google 권한 안내 창의 설명. 나머지는 SHEET_PERMISSION_COPY 를 쓴다
  permissionDescription: 'Google 시트를 다시 고르려면 다음 권한을 모두 허용해주세요.',
  // 시트는 저장되고 이름만 실패했을 때. 파일 상세정보의 문구(toSubmitError)와 같은 모양이다. 서버의 문구는 없을 수 있다
  titleFailed: (serverMessage) =>
    `시트는 변경되었지만 페이지 이름 수정에 실패했습니다. ${serverMessage ? `(${serverMessage})` : '다시 저장해 주세요.'}`,
  // 시트는 저장되고 이름의 답을 받지 못했을 때. 이름이 바뀌었을 수도 있어 실패로 단정하지 않는다
  titleUnknown:
    '시트는 변경되었지만 페이지 이름이 수정되었는지 확인할 수 없습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.',
}

// 생성 방식 선택지(4-01~4-04)
export const SHEET_CREATE_METHOD_COPY = {
  title: 'Google 스프레드시트로 만들기',
  description: '시트를 고친 뒤 버튼으로 반영',
}

// Google 권한 안내 창(5-01, 5-02)
export const SHEET_PERMISSION_COPY = {
  description: 'Google 시트를 골라 조회 페이지를 만들려면 다음 권한을 모두 허용해주세요.',
  permissions: [
    { title: 'Google Drive에서 내가 고른 시트 읽기' },
    {
      title: 'Google Forms의 질문 및 설정 수정',
      note: '폼으로 만들 때만 쓰지만 함께 허용해야 합니다.',
    },
  ],
}
