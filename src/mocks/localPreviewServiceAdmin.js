// 서비스 관리 화면(/admin)의 로컬 미리보기 데이터. 운영 묶음에 들어가지 않도록 localPreview.js 가 개발 모드에서만 불러온다.
// 응답 모양은 backend 저장소의 docs/design-docs/2026-12-23-admin-page-api-contract.md 와 같다.
// 데이터는 바꾸지 않는다. 조치의 결과는 회원과 페이지마다 정해져 있고, 새로고침하면 처음 상태다.
import { DEFAULT_TIMEOUT_MS, TIMEOUT_MESSAGE } from '../apis/requestTimeout.js'

// 불러오는 모양과 요청 중 잠금을 눈으로 볼 수 있는 길이
const GET_DELAY_MS = 250
const POST_DELAY_MS = 800
// 탈퇴 처리와 지금 동기화의 제한 시간(65초)보다 길어 결과를 모르는 상태가 된다.
const SLOW_RESPONSE_MS = 70 * 1000

const PAGE_SIZE = 20
const MAX_MEMBER_PAGES = 100
const MAX_DETAIL_LOGS = 50
// 서버는 종료하거나 삭제한 지 이 날수가 지나지 않은 페이지의 명단과 응답까지 남아 있다고 본다.
const STORED_ROW_DAYS = 35

// 빌드 산출물에 이 글자가 있으면 미리보기 데이터가 운영 묶음에 섞인 것이다.
const PREVIEW_MARKER = 'service-admin-preview-data'

// 화면에서 확인할 상태를 맡은 회원
export const PREVIEW_MEMBER_IDS = {
  // 정지·탈퇴에 성공한다. 종료일이 없는 페이지가 있고 작업 기록은 없다.
  normal: 48,
  // 정지 해제에 성공한다.
  locked: 47,
  // 닉네임이 없다.
  noNickname: 46,
  // 이메일이 없어 탈퇴 버튼을 켤 수 없다.
  noEmail: 45,
  // 탈퇴 처리가 중간에 멈춰 있다. 탈퇴를 다시 보내면 ADMIN-500 이다.
  withdrawing: 44,
  // 정지하면 ADMIN-409 가 온다.
  conflict: 43,
  // 화면을 연 뒤 이메일이 바뀌어 탈퇴하면 ADMIN-422 가 온다.
  emailChanged: 42,
  // 조치의 응답이 70초 걸린다.
  slow: 41,
  // 페이지가 100개를 넘는다.
  manyPages: 40,
  // 허용했던 구글 폼 권한을 해제했다. 진행 중인 구글 폼 페이지가 모두 멈춰 있다.
  revoked: 39,
  // 구글 서버 오류로 멈춘 페이지가 있다.
  unavailable: 38,
  // 삭제한 페이지가 여러 개다.
  deletedPages: 37,
  admin: 1,
}

// index 0 이 그 회원이 가장 최근에 만든 페이지다. 새 회원, 새 페이지일수록 값이 크다.
const createPageId = (memberId, index) =>
  `8123456789${String(memberId).padStart(3, '0')}${String(999 - index).padStart(5, '0')}`

// 화면에서 확인할 상태를 맡은 조회 페이지. 적지 않은 진행 중 페이지는 강제 종료에 성공한다.
// 지금 동기화는 적지 않은 구글 폼 페이지면 성공하고 새 응답이 없으며, 동기화 이상인 페이지면 같은 이유로 실패한다.
export const PREVIEW_PAGE_IDS = {
  // 강제 종료에 성공하고, 지금 동기화로 새 응답 3건을 가져온다. 작업 기록은 없다.
  normal: createPageId(PREVIEW_MEMBER_IDS.normal, 0),
  // 생성일과 예정일을 저장하기 전에 만들어 둘 다 없다. 구글 서버 오류가 한 번뿐이라 아직 동기화 이상이 아니다.
  noActiveUntil: createPageId(PREVIEW_MEMBER_IDS.normal, 2),
  // 생성일과 종료일을 저장하기 전에 만들고 종료해 둘 다 없다. 동기화 오류가 남아 있지만 종료돼 동기화 이상이 아니다.
  noClosedAt: createPageId(PREVIEW_MEMBER_IDS.normal, 4),
  // 관리자가 강제 종료해 작업 기록이 있다.
  forceClosed: createPageId(PREVIEW_MEMBER_IDS.locked, 1),
  // 구글 폼이 삭제돼 멈췄다.
  noOwnerNickname: createPageId(PREVIEW_MEMBER_IDS.noNickname, 0),
  // 응답을 저장하지 못해 멈췄다. 만든 회원의 이메일이 없다.
  noOwnerEmail: createPageId(PREVIEW_MEMBER_IDS.noEmail, 0),
  // 화면을 연 뒤 회원이 먼저 종료해, 강제 종료하거나 지금 동기화하면 ADMIN-409 가 온다.
  conflict: createPageId(PREVIEW_MEMBER_IDS.emailChanged, 0),
  // 구글 서버 오류로 멈췄다. 강제 종료와 지금 동기화의 응답이 70초 걸려 시간 초과가 된다.
  slow: createPageId(PREVIEW_MEMBER_IDS.slow, 0),
  // 화면을 연 뒤 만든 회원이 탈퇴해 페이지도 없어졌다. 강제 종료하거나 지금 동기화하면 EVENT-404 가 온다.
  gone: createPageId(PREVIEW_MEMBER_IDS.slow, 1),
  // 오늘 자동 종료된다.
  endsToday: createPageId(PREVIEW_MEMBER_IDS.manyPages, 0),
  // 예정일이 지났지만 종료 처리가 아직 돌지 않았다. 지금 동기화하면 종료되며 ADMIN-409 가 온다.
  overdue: createPageId(PREVIEW_MEMBER_IDS.manyPages, 1),
  // 제목이 길고 만든 회원의 닉네임과 이메일도 길다. 화면이 모르는 오류로 멈췄다.
  longTitle: createPageId(PREVIEW_MEMBER_IDS.manyPages, 2),
  noSearchColumns: createPageId(PREVIEW_MEMBER_IDS.manyPages, 3),
  // 구글 권한이 해제돼 멈췄고, 지금 동기화해도 같은 이유로 실패한 기록이 있다.
  permission: createPageId(PREVIEW_MEMBER_IDS.revoked, 0),
  // 한 번도 동기화하지 못했고, 다음 자동 시도 시각이 막 지났다.
  neverSynced: createPageId(PREVIEW_MEMBER_IDS.revoked, 2),
  // 구글 서버 오류로 멈췄지만 지금 동기화하면 성공한다.
  recovers: createPageId(PREVIEW_MEMBER_IDS.unavailable, 0),
  // 관리자가 강제 종료한 뒤 회원이 삭제했다. 작업 기록이 있고, 조회가 많은 페이지에도 들어간다.
  softDeleted: createPageId(PREVIEW_MEMBER_IDS.deletedPages, 1),
  // 진행 중에 바로 삭제해 서버가 종료 시각을 삭제한 시각과 같게 채웠다. 동기화 오류가 남아 있지만 삭제돼 동기화 이상이 아니다.
  softDeletedActive: createPageId(PREVIEW_MEMBER_IDS.deletedPages, 2),
  // 삭제한 지 35일이 지나 명단이 남아 있지 않다.
  softDeletedLongAgo: createPageId(PREVIEW_MEMBER_IDS.deletedPages, 3),
  // 종료한 지는 35일이 지났지만 삭제한 지는 지나지 않아 명단이 남아 있다고 본다.
  softDeletedLongAfterClose: createPageId(PREVIEW_MEMBER_IDS.deletedPages, 5),
}

// 서버 형식 시각(시간대 없는 'YYYY-MM-DDTHH:mm:ss'). 서버처럼 기기 시간대와 관계없이 한국 시간으로 적는다.
const MINUTE_MS = 60 * 1000
const DAY_MS = 24 * 60 * MINUTE_MS
const KST_OFFSET_MS = 9 * 60 * MINUTE_MS
const toKoreanTime = (offsetMs = 0) => new Date(Date.now() + KST_OFFSET_MS + offsetMs).toISOString().slice(0, 19)

// 소수 초 자릿수는 서버처럼 일정하지 않게 둔다.
const daysFromToday = (days, time = '09:00:11.120000') => `${toKoreanTime(days * DAY_MS).slice(0, 10)}T${time}`

// 지금에서 minutes 분 떨어진 시각. 얼마나 지났는지 셈하는 값에 쓴다.
const minutesFromNow = (minutes) => `${toKoreanTime(minutes * MINUTE_MS)}.120000`

const createSync = (overrides) => ({
  errorCode: null,
  failCount: 0,
  lastPollingAt: minutesFromNow(-4),
  nextPollingAt: minutesFromNow(6),
  ...overrides,
})

// 화면에서 확인할 상태가 되도록 덮어쓸 동기화 정보. 구글 폼 페이지에만 있다.
const SPECIAL_SYNCS = {
  [PREVIEW_PAGE_IDS.noActiveUntil]: { errorCode: 'GOOGLE_UNAVAILABLE', failCount: 1 },
  [PREVIEW_PAGE_IDS.noClosedAt]: { errorCode: 'GOOGLE_PERMISSION', failCount: 5 },
  [PREVIEW_PAGE_IDS.noOwnerNickname]: {
    errorCode: 'FORM_NOT_FOUND',
    failCount: 412,
    lastPollingAt: minutesFromNow(-3 * 24 * 60),
  },
  [PREVIEW_PAGE_IDS.noOwnerEmail]: { errorCode: 'INTERNAL', failCount: 2, lastPollingAt: minutesFromNow(-14) },
  [PREVIEW_PAGE_IDS.slow]: { errorCode: 'GOOGLE_UNAVAILABLE', failCount: 9, lastPollingAt: minutesFromNow(-55) },
  // 서버가 뒤에 더할 수 있는, 화면이 모르는 종류다.
  [PREVIEW_PAGE_IDS.longTitle]: { errorCode: 'SOMETHING_NEW', failCount: 3, lastPollingAt: minutesFromNow(-90) },
  [PREVIEW_PAGE_IDS.permission]: {
    errorCode: 'GOOGLE_PERMISSION',
    failCount: 97,
    lastPollingAt: minutesFromNow(-16 * 60 - 20),
  },
  [PREVIEW_PAGE_IDS.neverSynced]: {
    errorCode: 'GOOGLE_PERMISSION',
    failCount: 1,
    lastPollingAt: null,
    nextPollingAt: minutesFromNow(-1),
  },
  [PREVIEW_PAGE_IDS.recovers]: {
    errorCode: 'GOOGLE_UNAVAILABLE',
    failCount: 6,
    lastPollingAt: minutesFromNow(-30),
    nextPollingAt: minutesFromNow(3),
  },
  [PREVIEW_PAGE_IDS.softDeletedActive]: {
    errorCode: 'GOOGLE_PERMISSION',
    failCount: 12,
    lastPollingAt: minutesFromNow(-9 * 24 * 60),
    nextPollingAt: minutesFromNow(-8 * 24 * 60),
  },
}

// 서버의 판정(API 계약 6.1절)과 같다. 화면은 이 값을 받아 쓰기만 하고 다시 판정하지 않는다.
const ISSUE_FAIL_COUNTS = { GOOGLE_PERMISSION: 1, FORM_NOT_FOUND: 1 }
const isSyncIssue = ({ type, status, sync }) =>
  type === 'FORM' &&
  status === 'ACTIVE' &&
  sync.errorCode !== null &&
  sync.failCount >= (ISSUE_FAIL_COUNTS[sync.errorCode] ?? 2)

// 화면에서 확인할 상태가 되도록 덮어쓸 값
const SPECIAL_PAGES = {
  [PREVIEW_PAGE_IDS.noActiveUntil]: { createdAt: null, activeUntil: null },
  [PREVIEW_PAGE_IDS.noClosedAt]: { createdAt: null, closedAt: null },
  // 작업 기록의 강제 종료 시각과 같다.
  [PREVIEW_PAGE_IDS.forceClosed]: { closedAt: daysFromToday(-6, '14:20:31.512345') },
  [PREVIEW_PAGE_IDS.endsToday]: { createdAt: daysFromToday(-30), activeUntil: daysFromToday(0) },
  [PREVIEW_PAGE_IDS.overdue]: { type: 'FORM', createdAt: daysFromToday(-31), activeUntil: daysFromToday(-1) },
  [PREVIEW_PAGE_IDS.gone]: { type: 'FORM' },
  [PREVIEW_PAGE_IDS.longTitle]: {
    title:
      '2027학년도 1학기 컴퓨터정보공학부·소프트웨어학부·정보융합학부 연합 개강총회 및 신입생 환영회(뒤풀이 포함) 신청 확인',
    count: 12345,
    viewCount: 1234567,
  },
  // 작업 기록의 강제 종료 시각과 같다.
  [PREVIEW_PAGE_IDS.softDeleted]: {
    status: 'DELETED',
    viewCount: 9812,
    createdAt: daysFromToday(-32),
    closedAt: daysFromToday(-12, '14:20:31.512345'),
    deletedAt: daysFromToday(-2, '16:42:05.3'),
  },
  [PREVIEW_PAGE_IDS.softDeletedActive]: {
    status: 'DELETED',
    createdAt: daysFromToday(-35),
    activeUntil: daysFromToday(-5),
    closedAt: daysFromToday(-8, '11:08:47.123456'),
    deletedAt: daysFromToday(-8, '11:08:47.123456'),
  },
  [PREVIEW_PAGE_IDS.softDeletedLongAgo]: { status: 'DELETED', deletedAt: daysFromToday(-40, '20:15:00') },
  [PREVIEW_PAGE_IDS.softDeletedLongAfterClose]: { status: 'DELETED', deletedAt: daysFromToday(-20, '08:30:12.4') },
}

const PAGE_TITLES = [
  '겨울 MT 신청 확인',
  '2학기 학생회비 납부 확인',
  '학생회 지원 결과 발표',
  '개강총회 신청 확인',
]

// 앞의 activeCount 개만 진행 중이다. 목록의 최신순이 눈에 보이도록 만든 날을 회원마다 며칠씩 다르게 둔다.
const createPages = (memberId, totalCount, activeCount) =>
  Array.from({ length: totalCount }, (_, index) => {
    const isActive = index < activeCount
    const createdDaysAgo = (isActive ? 3 + index * 6 : 40 + index * 9) + ((48 - memberId) % 12)
    const id = createPageId(memberId, index)
    const page = {
      id,
      title: PAGE_TITLES[index % PAGE_TITLES.length],
      type: index % 2 === 0 ? 'FORM' : 'FILE',
      status: isActive ? 'ACTIVE' : 'CLOSED',
      count: isActive && index === 1 ? 0 : 86 + index * 37,
      viewCount: index === 0 ? 1284 : index * 53,
      createdAt: daysFromToday(-createdDaysAgo),
      activeUntil: isActive ? daysFromToday(30 - createdDaysAgo) : null,
      closedAt: isActive ? null : daysFromToday(30 - createdDaysAgo),
      deletedAt: null,
      ...SPECIAL_PAGES[id],
    }
    const sync = page.type === 'FORM' ? createSync(SPECIAL_SYNCS[id]) : null
    return { ...page, sync, syncIssue: isSyncIssue({ ...page, sync }) }
  })

const NICKNAMES = [
  '김민서', '이도윤', '박서연', '최지호', '정유진', '강현우', '조하은', '윤시우', '장예린', '임준서',
  '한소율', '오건우', '서지민', '신채원', '권태현', '황수아', '안지훈', '송나윤', '전민재', '홍다은',
]

const createMember = ({ id, totalPageCount = 0, activePageCount = 0, ...overrides }) => ({
  id,
  nickname: NICKNAMES[id % NICKNAMES.length],
  email: `member${String(id).padStart(3, '0')}@example.com`,
  status: 'NORMAL',
  isAdmin: false,
  googleFormPermission: id % 3 === 0 ? 'NOT_GRANTED' : 'GRANTED',
  createdAt: daysFromToday(-(52 - id) * 4, id % 2 === 0 ? '10:15:42' : '18:03:09.512345678'),
  withdrawInProgress: false,
  pages: createPages(id, totalPageCount, activePageCount),
  ...overrides,
})

const SPECIAL_MEMBERS = {
  [PREVIEW_MEMBER_IDS.normal]: {
    nickname: '김민서',
    googleFormPermission: 'GRANTED',
    totalPageCount: 5,
    activePageCount: 3,
  },
  [PREVIEW_MEMBER_IDS.locked]: { nickname: '정유진', status: 'LOCKED', totalPageCount: 3, activePageCount: 1 },
  [PREVIEW_MEMBER_IDS.noNickname]: { nickname: null, totalPageCount: 1, activePageCount: 1 },
  [PREVIEW_MEMBER_IDS.noEmail]: {
    email: null,
    googleFormPermission: 'GRANTED',
    totalPageCount: 1,
    activePageCount: 1,
  },
  [PREVIEW_MEMBER_IDS.withdrawing]: {
    nickname: '박서연',
    status: 'LOCKED',
    withdrawInProgress: true,
    totalPageCount: 2,
  },
  [PREVIEW_MEMBER_IDS.conflict]: { nickname: '최지호', totalPageCount: 1 },
  [PREVIEW_MEMBER_IDS.emailChanged]: { nickname: '윤시우', totalPageCount: 2, activePageCount: 1 },
  [PREVIEW_MEMBER_IDS.slow]: { nickname: '한소율', totalPageCount: 4, activePageCount: 2 },
  [PREVIEW_MEMBER_IDS.manyPages]: {
    nickname: '컴퓨터정보공학부 제25대 학생회 집행부 (비상대책위원회)',
    email: 'computer.information.engineering.student.council@example.com',
    totalPageCount: 112,
    activePageCount: 4,
  },
  [PREVIEW_MEMBER_IDS.revoked]: {
    nickname: '이하준',
    googleFormPermission: 'GRANTED',
    totalPageCount: 4,
    activePageCount: 3,
  },
  [PREVIEW_MEMBER_IDS.unavailable]: { nickname: '문서윤', totalPageCount: 1, activePageCount: 1 },
  [PREVIEW_MEMBER_IDS.deletedPages]: { nickname: '배수현', totalPageCount: 6, activePageCount: 1 },
  [PREVIEW_MEMBER_IDS.admin]: {
    nickname: '로컬 미리보기',
    isAdmin: true,
    googleFormPermission: 'GRANTED',
    totalPageCount: 2,
    activePageCount: 1,
  },
}

// 최신순(id 내림차순). 나머지 회원은 페이지가 0~2개다.
const members = Array.from({ length: 48 }, (_, index) => 48 - index).map((id) =>
  createMember({
    id,
    totalPageCount: id % 3,
    activePageCount: Math.min(id % 2, id % 3),
    status: id === 21 ? 'LOCKED' : 'NORMAL',
    ...SPECIAL_MEMBERS[id],
  }),
)

const findMember = (id) => members.find((member) => member.id === Number(id))

// 서버와 같이 생성일 최신순이다. 생성일이 없으면 맨 뒤에 두고, 생성일이 같으면 ID 가 큰 것이 먼저다.
// 시각은 형식이, ID 는 길이가 모두 같아 글자 그대로 견준다.
const compareNewest = (a, b) => {
  const [createdA, createdB] = [a.createdAt ?? '', b.createdAt ?? '']
  if (createdA !== createdB) return createdA < createdB ? 1 : -1
  return a.id < b.id ? 1 : -1
}

const pages = members
  .flatMap(({ id, nickname, email, pages: ownPages }) =>
    ownPages.map((page) => ({ ...page, owner: { id, nickname, email } })),
  )
  .sort(compareNewest)

const issuePages = pages.filter((page) => page.syncIssue)

const findPage = (id) => pages.find((page) => page.id === id)

const PREVIEW_ADMIN = { id: PREVIEW_MEMBER_IDS.admin, nickname: '로컬 미리보기', exists: true }

const memberTarget = (id) => {
  const member = findMember(id)
  return { type: 'MEMBER', id: String(id), name: member?.nickname ?? null, exists: member !== undefined }
}

const pageTarget = (id) => {
  const page = findPage(id)
  return { type: 'PAGE', id, name: page?.title ?? null, exists: page !== undefined }
}

const createLog = (log) => ({
  reason: null,
  result: 'SUCCESS',
  syncErrorCode: null,
  newResponseCount: null,
  admin: PREVIEW_ADMIN,
  ...log,
})

const SPECIAL_LOGS = [
  { action: 'MEMBER_LOCK', target: memberTarget(PREVIEW_MEMBER_IDS.locked), reason: '약관 위반' },
  {
    action: 'MEMBER_WITHDRAW',
    target: memberTarget(PREVIEW_MEMBER_IDS.withdrawing),
    reason: '본인 요청 · 이메일',
    result: 'IN_PROGRESS',
  },
  { action: 'MEMBER_WITHDRAW', target: memberTarget(63), reason: '본인 요청(문의 접수)' },
  { action: 'MEMBER_UNLOCK', target: memberTarget(PREVIEW_MEMBER_IDS.noNickname), reason: '소명 확인' },
  {
    action: 'MEMBER_LOCK',
    target: memberTarget(PREVIEW_MEMBER_IDS.manyPages),
    reason:
      '다른 단체의 이름으로 조회 페이지를 여러 개 만들었다는 신고가 접수되어 확인할 때까지 이용을 정지합니다. 확인이 끝나면 정지를 풀고 결과를 문의 메일로 안내할 예정입니다.',
  },
  // 관리자였던 회원이 탈퇴한 기록
  {
    action: 'MEMBER_LOCK',
    target: memberTarget(21),
    reason: PREVIEW_MARKER,
    admin: { id: 7, nickname: null, exists: false },
  },
  { action: 'PAGE_CLOSE', target: pageTarget(PREVIEW_PAGE_IDS.forceClosed), reason: '신고 접수 · 학교 사칭' },
  {
    action: 'PAGE_SYNC',
    target: pageTarget(PREVIEW_PAGE_IDS.permission),
    result: 'FAILED',
    syncErrorCode: 'GOOGLE_PERMISSION',
  },
  { action: 'PAGE_SYNC', target: pageTarget(PREVIEW_PAGE_IDS.recovers), newResponseCount: 3 },
  { action: 'PAGE_SYNC', target: pageTarget(PREVIEW_PAGE_IDS.recovers), newResponseCount: 0 },
  // 만든 회원이 탈퇴해 없어진 조회 페이지이고, 화면이 모르는 오류다.
  {
    action: 'PAGE_SYNC',
    target: pageTarget('812345678901234568'),
    result: 'FAILED',
    syncErrorCode: 'SOMETHING_NEW',
  },
  // 뒤에 생길 수 있는 기록이다. 먼저 와도 화면이 깨지지 않아야 한다.
  { action: 'MEMBER_NOTE', target: memberTarget(30), reason: '화면이 모르는 작업' },
  { action: 'PAGE_CLOSE', target: pageTarget(PREVIEW_PAGE_IDS.softDeleted), reason: '개인정보 노출 신고 접수' },
]

// 두 번째 페이지가 생기도록 평범한 기록으로 채운다.
const logs = [
  ...SPECIAL_LOGS,
  ...Array.from({ length: 18 }, (_, index) => ({
    action: index % 2 === 0 ? 'MEMBER_UNLOCK' : 'MEMBER_LOCK',
    target: memberTarget(36 - Math.floor(index / 2)),
    reason: index % 2 === 0 ? '소명 확인' : '약관 위반',
  })),
].map((log, index) =>
  createLog({ id: 140 - index, createdAt: daysFromToday(-index, '14:20:31.512345'), ...log }),
)

const LOG_TABS = {
  CLOSE: ['PAGE_CLOSE'],
  LOCK: ['MEMBER_LOCK', 'MEMBER_UNLOCK'],
  WITHDRAW: ['MEMBER_WITHDRAW'],
  SYNC: ['PAGE_SYNC'],
}

const respond = (value, delayMs) =>
  new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), delayMs))
const success = (data) => (data === undefined ? { success: true } : { success: true, data })
const failure = (errorCode, errorMessage) => ({ success: false, error: { errorCode, errorMessage } })
const notFound = (url) => Promise.reject(new Error(`로컬 미리보기 응답이 없는 요청입니다: ${url}`))
const MEMBER_NOT_FOUND = failure('USER-404', '회원이 존재하지 않습니다.')
const PAGE_NOT_FOUND = failure('EVENT-404', '조회 페이지가 존재하지 않습니다.')

const paginate = (items, params, counts) => {
  const page = Math.max(0, Number(params.get('page') ?? 0))
  return {
    content: items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    page,
    size: PAGE_SIZE,
    totalElements: items.length,
    totalPages: Math.ceil(items.length / PAGE_SIZE),
    counts,
  }
}

// 허용했는데 진행 중인 구글 폼 페이지가 권한 오류로 멈춰 있으면 해제된 것으로 본다(API 계약 4.1절).
const getPermission = ({ googleFormPermission, pages }) =>
  googleFormPermission === 'GRANTED' &&
  pages.some(({ status, sync }) => status === 'ACTIVE' && sync?.errorCode === 'GOOGLE_PERMISSION')
    ? 'REVOKED'
    : googleFormPermission

const toMemberSummary = ({ id, nickname, email, status, isAdmin, googleFormPermission, pages, createdAt }) => ({
  id,
  nickname,
  email,
  status,
  isAdmin,
  googleFormPermission: getPermission({ googleFormPermission, pages }),
  activePageCount: pages.filter((page) => page.status === 'ACTIVE').length,
  totalPageCount: pages.length,
  createdAt,
})

const getMemberList = (params) => {
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const matched = members.filter(({ nickname, email }) =>
    [nickname, email].some((value) => (value ?? '').toLowerCase().includes(q)),
  )
  const locked = matched.filter((member) => member.status === 'LOCKED')
  return paginate((params.get('status') === 'LOCKED' ? locked : matched).map(toMemberSummary), params, {
    all: matched.length,
    locked: locked.length,
  })
}

// 종료일이 없는 옛 종료 페이지는 오래된 것으로 보고 빼며, 시각은 같은 형식의 글자라 그대로 견줄 수 있다.
const isWithinStoredDays = (value) => value !== null && value > daysFromToday(-STORED_ROW_DAYS)
const hasStoredRows = ({ status, closedAt, deletedAt }) =>
  status === 'ACTIVE' || isWithinStoredDays(closedAt) || isWithinStoredDays(deletedAt)

const getLogsOf = (type, id) =>
  logs.filter((log) => log.target.type === type && log.target.id === id).slice(0, MAX_DETAIL_LOGS)

// 회원 상세의 페이지에는 동기화 이상인지만 붙고 자세한 정보(sync)는 없다.
const toMemberPage = (page) => {
  const summary = { ...page }
  delete summary.sync
  return summary
}

const getMemberDetail = (member) => ({
  ...toMemberSummary(member),
  storedRowCount: member.pages.filter(hasStoredRows).reduce((total, page) => total + page.count, 0),
  withdrawInProgress: member.withdrawInProgress,
  pages: member.pages.slice(0, MAX_MEMBER_PAGES).map(toMemberPage),
  logs: getLogsOf('MEMBER', String(member.id)),
})

// 검색어가 페이지 ID 이거나 조회 링크면 그 ID 다(API 계약 2.6절). 서버와 같이 조각마다 '#' 앞의 첫 '?' 뒤를 '&' 로 나눠
// 처음 나온 eventId 의 값 전체를 읽는다. 물음표가 없으면 eventId=… 만 붙여 넣은 것으로 보고 전체를 쓴다.
const PAGE_ID = /^[0-9]{1,19}$/
const PAGE_ID_PARAMETER = 'eventId='
const getLinkParameters = (link) => {
  const [address] = link.split('#')
  return address.slice(address.indexOf('?') + 1).split('&')
}
const getSearchedPageId = (q) => {
  if (PAGE_ID.test(q)) return q
  const value = q
    .split(/\s+/)
    .flatMap(getLinkParameters)
    .find((parameter) => parameter.startsWith(PAGE_ID_PARAMETER))
    ?.slice(PAGE_ID_PARAMETER.length)
  return PAGE_ID.test(value ?? '') ? value : null
}

const getPageList = (params) => {
  const q = (params.get('q') ?? '').trim()
  const searchedId = getSearchedPageId(q)
  const matched = pages.filter(
    ({ id, title, owner }) =>
      id === searchedId ||
      [title, owner.nickname, owner.email].some((value) => (value ?? '').toLowerCase().includes(q.toLowerCase())),
  )
  const active = matched.filter((page) => page.status === 'ACTIVE')
  const issue = matched.filter((page) => page.syncIssue)
  const closed = matched.filter((page) => page.status === 'CLOSED')
  const deleted = matched.filter((page) => page.status === 'DELETED')
  const tabs = { ACTIVE: active, ISSUE: issue, CLOSED: closed, DELETED: deleted }
  return paginate(tabs[params.get('status')] ?? matched, params, {
    all: matched.length,
    active: active.length,
    issue: issue.length,
    closed: closed.length,
    deleted: deleted.length,
  })
}

const getPageDetail = (page) => ({
  ...page,
  searchColumns: page.id === PREVIEW_PAGE_IDS.noSearchColumns ? [] : ['이름', '학번'],
  logs: getLogsOf('PAGE', page.id),
})

const getLogList = (params) => {
  const countOf = (tab) => logs.filter((log) => LOG_TABS[tab].includes(log.action)).length
  const actions = LOG_TABS[params.get('action')]
  return paginate(actions ? logs.filter((log) => actions.includes(log.action)) : logs, params, {
    all: logs.length,
    close: countOf('CLOSE'),
    lock: countOf('LOCK'),
    withdraw: countOf('WITHDRAW'),
    sync: countOf('SYNC'),
  })
}

// 조회 수를 날짜별로 쌓기 시작한 지 5일째다. 그 앞은 기록이 없어 null 이고, 조회가 없던 날은 0 이다.
const RECORDED_VIEWS = [47, 24, 0, 27, 15]
const TREND_DAYS = 30
const TREND_MONTHS = 6
const TOP_PAGE_COUNT = 5

const toDate = (dateTime) => dateTime.slice(0, 10)
const sumOf = (items, getValue) => items.reduce((total, item) => total + getValue(item), 0)

// 이번 달과 앞의 다섯 달('YYYY-MM')
const getRecentMonths = (today) => {
  const [year, month] = today.split('-').map(Number)
  return Array.from({ length: TREND_MONTHS }, (_, index) =>
    new Date(Date.UTC(year, month - TREND_MONTHS + index, 1)).toISOString().slice(0, 7),
  )
}

const getViewTrend = () => {
  const days = Array.from({ length: TREND_DAYS }, (_, index) => ({
    date: toDate(daysFromToday(index - TREND_DAYS + 1)),
    views: RECORDED_VIEWS[index - TREND_DAYS + RECORDED_VIEWS.length] ?? null,
  }))
  return {
    recordStartDate: days.find(({ views }) => views !== null).date,
    total: sumOf(days, ({ views }) => views ?? 0),
    days,
  }
}

// 현황은 서버처럼 부를 때마다 회원과 조회 페이지에서 센다. 그래서 목록·상세의 숫자와 맞는다.
const getStats = () => {
  const asOf = toKoreanTime()
  const weekStart = daysFromToday(-6, '00:00:00')
  const isRecent = ({ createdAt }) => createdAt >= weekStart
  // 생성일이 없는 옛 페이지는 어느 달에도 세지 않는다.
  const isCreatedIn = (month) => ({ createdAt }) => createdAt?.startsWith(month)
  const countPages = (matches) => pages.filter(matches).length
  const activeCount = countPages(({ status }) => status === 'ACTIVE')
  const viewTrend = getViewTrend()

  return {
    asOf,
    today: toDate(asOf),
    members: { total: members.length, joinedLast7Days: members.filter(isRecent).length },
    activePages: { total: activeCount, createdLast7Days: countPages(isRecent) },
    views: {
      total: sumOf(pages, ({ viewCount }) => viewCount),
      last7Days: sumOf(viewTrend.days.slice(-7), ({ views }) => views ?? 0),
    },
    people: { total: sumOf(pages, ({ count }) => count) },
    viewTrend,
    monthly: getRecentMonths(toDate(asOf)).map((month) => ({
      month,
      joinedMembers: members.filter(isCreatedIn(month)).length,
      createdPages: countPages(isCreatedIn(month)),
    })),
    topPages: pages
      .filter(({ viewCount }) => viewCount > 0)
      .sort((a, b) => b.viewCount - a.viewCount || (a.id < b.id ? 1 : -1))
      .slice(0, TOP_PAGE_COUNT)
      .map(({ id, title, viewCount }) => ({ id, title, viewCount })),
    pageComposition: {
      total: pages.length,
      active: activeCount,
      closed: countPages(({ status }) => status === 'CLOSED'),
      deleted: countPages(({ status }) => status === 'DELETED'),
      file: countPages(({ type }) => type === 'FILE'),
      form: countPages(({ type }) => type === 'FORM'),
    },
  }
}

export const getServiceAdminPreview = (url, { delayMs = GET_DELAY_MS } = {}) => {
  const { pathname, searchParams } = new URL(url, 'http://hubspace.local')
  if (pathname === '/v1/admin/members') return respond(success(getMemberList(searchParams)), delayMs)
  if (pathname === '/v1/admin/pages') return respond(success(getPageList(searchParams)), delayMs)
  if (pathname === '/v1/admin/logs') return respond(success(getLogList(searchParams)), delayMs)
  if (pathname === '/v1/admin/stats') return respond(success(getStats()), delayMs)
  if (pathname === '/v1/admin/issue-count') return respond(success({ count: issuePages.length }), delayMs)

  const match = pathname.match(/^\/v1\/admin\/(members|pages)\/(\d+)$/)
  if (!match) return notFound(url)
  if (match[1] === 'pages') {
    const page = findPage(match[2])
    return respond(page ? success(getPageDetail(page)) : PAGE_NOT_FOUND, delayMs)
  }
  const member = findMember(match[2])
  return respond(member ? success(getMemberDetail(member)) : MEMBER_NOT_FOUND, delayMs)
}

// 서버가 확인하는 순서(API 계약 4.3~4.5절)와 같다.
const getMemberActionResponse = (member, action, body) => {
  const ids = PREVIEW_MEMBER_IDS
  if (action !== 'unlock' && member.isAdmin) {
    return failure('ADMIN-403', '관리자 계정은 이용 정지하거나 탈퇴 처리할 수 없습니다.')
  }
  if (action === 'withdraw') {
    if (member.id === ids.emailChanged || body.email !== member.email) {
      return failure('ADMIN-422', '입력한 이메일이 회원 이메일과 일치하지 않습니다.')
    }
    if (member.withdrawInProgress) {
      return failure('ADMIN-500', '탈퇴 처리를 끝내지 못했습니다. 같은 내용으로 다시 시도해 주세요.')
    }
    return success({ memberId: member.id, state: 'COMPLETED' })
  }
  if (action === 'lock' && (member.id === ids.conflict || member.status === 'LOCKED')) {
    return failure('ADMIN-409', '이미 이용 정지된 회원입니다.')
  }
  if (action === 'unlock' && member.withdrawInProgress) {
    return failure('ADMIN-409', '탈퇴 처리가 진행 중인 회원입니다. 탈퇴 처리를 다시 시도해 끝내 주세요.')
  }
  if (action === 'unlock' && member.status !== 'LOCKED') {
    return failure('ADMIN-409', '이용 정지 상태가 아닌 회원입니다.')
  }
  return success()
}

// 화면에는 삭제된 페이지의 조치 버튼이 없다. 서버는 화면을 연 뒤 삭제된 페이지에 이 응답을 준다.
const PAGE_ALREADY_DELETED = failure('ADMIN-409', '이미 삭제된 조회 페이지입니다.')

const getCloseResponse = (page) => {
  if (page.status === 'DELETED') return PAGE_ALREADY_DELETED
  return page.id === PREVIEW_PAGE_IDS.conflict || page.status === 'CLOSED'
    ? failure('ADMIN-409', '이미 종료된 조회 페이지입니다.')
    : success()
}

const NEW_RESPONSE_COUNTS = { [PREVIEW_PAGE_IDS.normal]: 3, [PREVIEW_PAGE_IDS.recovers]: 0 }

// 시도하지 못한 것만 오류이고, 구글에서 가져오지 못한 것은 성공 응답의 synced 로 알린다(API 계약 6.4절).
const getSyncResponse = (page) => {
  if (page.status === 'DELETED') return PAGE_ALREADY_DELETED
  if (page.id === PREVIEW_PAGE_IDS.conflict || page.type !== 'FORM' || page.status !== 'ACTIVE') {
    return failure('ADMIN-409', '진행 중인 구글 폼 조회 페이지에서만 동기화할 수 있습니다.')
  }
  if (page.id === PREVIEW_PAGE_IDS.overdue) {
    return failure('ADMIN-409', '자동 종료 시점이 지나 종료된 조회 페이지입니다.')
  }
  const newResponseCount = NEW_RESPONSE_COUNTS[page.id]
  return page.syncIssue && newResponseCount === undefined
    ? success({ synced: false, newResponseCount: null, errorCode: page.sync.errorCode, syncIssue: true })
    : success({ synced: true, newResponseCount: newResponseCount ?? 0, errorCode: null, syncIssue: false })
}

const PAGE_ACTIONS = { close: getCloseResponse, sync: getSyncResponse }

// 조치 하나의 응답. isSlow 면 응답이 70초 걸린다.
const getAction = (id, action, body) => {
  const getPageResponse = PAGE_ACTIONS[action]
  if (getPageResponse) {
    const page = id === PREVIEW_PAGE_IDS.gone ? undefined : findPage(id)
    return { response: page ? getPageResponse(page) : PAGE_NOT_FOUND, isSlow: id === PREVIEW_PAGE_IDS.slow }
  }
  const member = findMember(id)
  return {
    response: member ? getMemberActionResponse(member, action, body) : MEMBER_NOT_FOUND,
    isSlow: member?.id === PREVIEW_MEMBER_IDS.slow,
  }
}

export const postServiceAdminPreview = (url, body, config = {}, { delayMs = POST_DELAY_MS } = {}) => {
  const match = url.match(/^\/v1\/admin\/(?:members\/(\d+)\/(lock|unlock|withdraw)|pages\/(\d+)\/(close|sync))$/)
  if (!match) return notFound(url)
  const id = match[1] ?? match[3]
  const action = match[2] ?? match[4]

  // 지금 동기화는 사유를 받지 않는다.
  if (action !== 'sync' && (!body?.reason?.trim() || body.reason.length > 200)) {
    return Promise.reject(
      Object.assign(new Error('Request failed with status code 400'), {
        response: {
          status: 400,
          data: { errorCode: 'ADMIN-400', errorMessage: '사유를 1~200자로 입력해 주세요.' },
        },
      }),
    )
  }

  const { response, isSlow } = getAction(id, action, body)
  const timeoutMs = config.timeout ?? DEFAULT_TIMEOUT_MS
  const responseMs = isSlow ? SLOW_RESPONSE_MS : delayMs
  if (responseMs > timeoutMs) {
    return new Promise((_, reject) =>
      setTimeout(() => reject(Object.assign(new Error(TIMEOUT_MESSAGE), { code: 'ECONNABORTED' })), timeoutMs),
    )
  }
  return respond(response, responseMs)
}
