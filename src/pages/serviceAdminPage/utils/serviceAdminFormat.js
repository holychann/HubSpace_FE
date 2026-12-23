// 서비스 관리 화면에 보일 글자를 만든다. 값이 없거나 모르는 값이면 '-' 로 보여 화면이 깨지지 않게 한다.
// 브라우저 전역에 기대지 않아 node --test 로 검사한다.
const EMPTY = '-'

// 서버 시각은 시간대 없는 한국 시간이고 소수 초 자릿수가 일정하지 않다. Date 로 바꾸지 않고 적힌 숫자를 그대로 쓴다.
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}):\d{2}/

export const formatDate = (value) => {
  const match = DATE_TIME.exec(value ?? '')
  return match ? `${match[1]}.${match[2]}.${match[3]}` : EMPTY
}

export const formatDateTime = (value) => {
  const match = DATE_TIME.exec(value ?? '')
  return match ? `${match[1]}.${match[2]}.${match[3]} ${match[4]}` : EMPTY
}

export const formatCount = (value) => (Number.isFinite(value) ? value.toLocaleString('ko-KR') : EMPTY)

const createLabel = (labels) => {
  const byValue = new Map(Object.entries(labels))
  return (value) => byValue.get(value) ?? EMPTY
}

export const getMemberStatusLabel = createLabel({ NORMAL: '정상', LOCKED: '이용 정지' })

export const getPermissionLabel = createLabel({
  NOT_GRANTED: '허용 안 함',
  GRANTED: '허용',
  REVOKED: '해제됨',
})

export const getPageTypeLabel = createLabel({ FILE: '파일', FORM: '구글 폼' })

export const getPageStatusLabel = createLabel({ ACTIVE: '진행 중', CLOSED: '종료' })

export const getActionLabel = createLabel({
  MEMBER_LOCK: '이용 정지',
  MEMBER_UNLOCK: '정지 해제',
  MEMBER_WITHDRAW: '탈퇴 처리',
  PAGE_CLOSE: '강제 종료',
  PAGE_SYNC: '지금 동기화',
})

export const getMemberName = ({ id, nickname }) => (nickname?.trim() ? nickname : `회원 #${id}`)

// 확인 모달의 문장에서 부르는 말. 번호만 있는 회원도 조사가 자연스럽게 '회원'으로 끝낸다.
export const getMemberCallName = ({ id, nickname }) => (nickname?.trim() ? `${nickname} 회원` : `#${id} 회원`)

// 진행 중이면 자동 종료 예정일, 종료했으면 종료한 날이다.
export const getEndDate = ({ status, activeUntil, closedAt }) => {
  if (status === 'ACTIVE') return formatDate(activeUntil)
  if (status === 'CLOSED') return formatDate(closedAt)
  return EMPTY
}

// 기록에는 이름이 저장돼 있지 않아 서버가 지금의 이름을 붙여 준다. 대상이 없어졌으면 번호나 '삭제된 조회 페이지'로 부른다.
// path 는 대상의 상세 주소다. 대상이 없어졌거나 모르는 종류면 null 이다.
export const getLogTarget = ({ type, id, name, exists }) => {
  if (type === 'MEMBER') {
    return exists
      ? { text: getMemberName({ id, nickname: name }), path: `/admin/members/${id}`, isGone: false }
      : { text: `탈퇴한 회원 #${id}`, path: null, isGone: true }
  }
  if (type === 'PAGE') {
    return exists
      ? { text: name || EMPTY, path: `/admin/pages/${id}`, isGone: false }
      : { text: '삭제된 조회 페이지', path: null, isGone: true }
  }
  return { text: EMPTY, path: null, isGone: false }
}

export const getLogAdminName = ({ id, nickname, exists }) => (exists && nickname ? nickname : `관리자 #${id}`)

// '42명 중 1–16'
export const formatRange = ({ page, size, totalElements, content }, unit) => {
  const total = `${formatCount(totalElements)}${unit}`
  if (content.length === 0) return total
  const start = page * size + 1
  return `${total} 중 ${formatCount(start)}–${formatCount(start + content.length - 1)}`
}

// 상세에는 최신 페이지 100개까지만 온다.
export const getHiddenPageCount = ({ totalPageCount, pages }) => Math.max(0, totalPageCount - pages.length)

// 조치 뒤 목록이 줄어 지금 페이지가 범위를 넘었으면 마지막 페이지(1부터 센 번호)를, 아니면 null 을 돌려준다.
export const getPageBeyondLast = ({ content, page, totalElements, totalPages }) =>
  content.length === 0 && totalElements > 0 && page >= totalPages ? totalPages : null

// 남은 항목이 있고 범위 안의 페이지인데 비어 왔는지. 개수를 센 뒤 목록을 읽기 전에 항목이 지워지면 생긴다.
export const isUnexpectedlyEmpty = ({ content, page, totalElements, totalPages }) =>
  content.length === 0 && totalElements > 0 && page < totalPages
