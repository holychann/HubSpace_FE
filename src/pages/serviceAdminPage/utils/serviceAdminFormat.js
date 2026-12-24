// 서비스 관리 화면에 보일 글자를 만든다. 값이 없거나 모르는 값이면 '-' 로 보여 화면이 깨지지 않게 한다.
// 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { getSyncErrorShortLabel } from './syncError.js'

const EMPTY = '-'
const NEVER_SYNCED = '기록 없음'

// 서버 시각은 시간대 없는 한국 시간이고 소수 초 자릿수가 일정하지 않다. Date 로 바꾸지 않고 적힌 숫자를 그대로 쓴다.
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}):\d{2}/

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

// 'YYYY-MM-DD'를 적힌 글자대로 나눈다. 모르는 모양이거나 13월, 2월 30일처럼 달력에 없는 날이면 null.
export const parseDay = (value) => {
  const match = DAY.exec(value ?? '')
  if (!match) return null
  const [, year, month, day] = match
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()
  const isOnCalendar = Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= lastDay
  return isOnCalendar ? { year, month, day } : null
}

export const formatDate = (value) => {
  const match = DATE_TIME.exec(value ?? '')
  return match ? `${match[1]}.${match[2]}.${match[3]}` : EMPTY
}

export const formatDateTime = (value) => {
  const match = DATE_TIME.exec(value ?? '')
  return match ? `${match[1]}.${match[2]}.${match[3]} ${match[4]}` : EMPTY
}

// 연도를 뺀 '12.23 14:20'. 읽을 수 없으면 null.
const formatShortTime = (value) => {
  const match = DATE_TIME.exec(value ?? '')
  return match ? `${match[2]}.${match[3]} ${match[4]}` : null
}

// 동기화 시각은 대개 며칠 안이라 연도를 뺀다. 없으면 한 번도 동기화하지 못한 것이다.
export const formatSyncTime = (value) => formatShortTime(value) ?? NEVER_SYNCED

// 시와 분, 초까지 시계에 있는 때만 받는다.
const AS_OF = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?$/

// 현황을 셈한 때. 잘못된 시각은 언제의 숫자인지 오해하게 하므로 빈 글자를 돌려주고, 화면은 자리를 비운다.
export const formatAsOf = (value) => {
  const match = AS_OF.exec(value ?? '')
  return match && parseDay(match[1]) ? `${formatShortTime(value)} 기준` : ''
}

// 서버 시각이 가리키는 순간. 얼마나 지났는지 셈할 때만 쓴다. 기기 시간대와 관계없이 한국 시간으로 읽는다.
const toInstant = (value) => (DATE_TIME.test(value ?? '') ? Date.parse(`${value.slice(0, 19)}+09:00`) : null)

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

// '16시간 전'. 기기 시계가 서버보다 늦어 앞선 시각으로 보여도 방금 전으로 본다.
export const formatElapsed = (value, now = new Date()) => {
  const instant = toInstant(value)
  if (instant === null) return NEVER_SYNCED
  const elapsed = now.getTime() - instant
  if (elapsed < MINUTE_MS) return '방금 전'
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)}분 전`
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)}시간 전`
  return `${formatCount(Math.floor(elapsed / DAY_MS))}일 전`
}

// 다음 자동 시도의 시각. 자동 동기화는 1분마다 시작해 예정 시각이 잠깐 지날 수 있고, 그때는 '곧'이다. 예정이 없으면 null.
export const formatNextPolling = (value, now = new Date()) => {
  const instant = toInstant(value)
  if (instant === null) return null
  return instant <= now.getTime() ? '곧' : value.slice(11, 16)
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

// 이상인지는 서버만 판정한다. 화면은 진행 중인 페이지에서만 그 값을 쓴다.
export const hasSyncIssue = ({ status, syncIssue }) => status === 'ACTIVE' && syncIssue === true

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

// 기록의 사유 칸. 지금 동기화는 사유를 받지 않으므로 결과를 적는다.
export const getLogNote = ({ action, reason, result, syncErrorCode, newResponseCount }) => {
  if (action !== 'PAGE_SYNC') return reason || EMPTY
  if (result === 'SUCCESS') {
    return newResponseCount > 0 ? `성공 · 새 응답 ${formatCount(newResponseCount)}건` : '성공 · 새 응답 없음'
  }
  if (result !== 'FAILED') return EMPTY
  const cause = getSyncErrorShortLabel(syncErrorCode)
  return cause ? `실패 · ${cause}` : '실패'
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
