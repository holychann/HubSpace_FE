// 현황(GET /v1/admin/stats)의 숫자를 화면에 보일 글자와 막대 길이로 바꾼다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { formatCount, parseDay } from './serviceAdminFormat.js'

/** @returns {{ label: string, value: string, unit: string, note: string }[]} */
export const getOverviewKpis = ({ members, activePages, views, people }) => [
  {
    label: '회원',
    value: formatCount(members.total),
    unit: '명',
    note: `최근 7일 ${formatCount(members.joinedLast7Days)}명 가입`,
  },
  {
    label: '진행 중인 조회 페이지',
    value: formatCount(activePages.total),
    unit: '개',
    note: `최근 7일 ${formatCount(activePages.createdLast7Days)}개 생성`,
  },
  {
    label: '누적 조회',
    value: formatCount(views.total),
    unit: '회',
    note: `최근 7일 ${formatCount(views.last7Days)}회`,
  },
  { label: '누적 인원', value: formatCount(people.total), unit: '명', note: '명단과 응답을 더한 수' },
]

// 막대 길이의 비율(0~1). 값이 0 이거나 수가 아니거나 견줄 값이 없으면 막대를 그리지 않게 0 이다.
export const getBarRatio = (value, max) =>
  Number.isFinite(value) && value > 0 && max > 0 ? Math.min(1, value / max) : 0

// 가장 긴 막대가 될 값. 수가 아닌 값이 섞여도 나머지 막대는 그대로 그린다.
const getMax = (values) => Math.max(0, ...values.filter(Number.isFinite))

const toBar = (value, max) => ({ value: formatCount(value), ratio: getBarRatio(value, max) })

// 이번 달은 아직 끝나지 않아 다른 달보다 낮게 보인다. 며칠까지의 수인지 적는다. today 는 'YYYY-MM-DD' 고, 읽을 수 없으면 뺀다.
export const getMonthlyNote = (today) => {
  const parsed = parseDay(today)
  return parsed ? `최근 6개월, ${Number(parsed.month)}월은 ${Number(parsed.day)}일까지` : '최근 6개월'
}

// 'YYYY-MM'을 '7월'로 적는다.
const formatMonth = (month) => {
  const parsed = parseDay(`${month}-01`)
  return parsed ? `${Number(parsed.month)}월` : '-'
}

/** 나란히 놓고 견주는 두 그래프라 같은 수는 같은 높이가 되게 가장 큰 값을 함께 쓴다. */
export const getMonthlyBars = (monthly) => {
  const max = getMax(monthly.flatMap(({ joinedMembers, createdPages }) => [joinedMembers, createdPages]))
  const toBars = (key) => monthly.map((item) => ({ month: formatMonth(item.month), ...toBar(item[key], max) }))
  return { joinedMembers: toBars('joinedMembers'), createdPages: toBars('createdPages') }
}

export const getTopPageBars = (topPages) => {
  const max = getMax(topPages.map(({ viewCount }) => viewCount))
  return topPages.map(({ id, title, viewCount }) => ({
    id,
    label: title,
    path: `/admin/pages/${id}`,
    ...toBar(viewCount, max),
  }))
}

// 상태로 나눈 세 줄과 형식으로 나눈 두 줄. 각각 더하면 전체가 되므로 전체를 기준으로 그린다.
export const getCompositionBars = ({ total, active, closed, deleted, file, form }) => [
  { id: 'active', label: '진행 중', ...toBar(active, total) },
  { id: 'closed', label: '종료', ...toBar(closed, total) },
  { id: 'deleted', label: '삭제', ...toBar(deleted, total) },
  { id: 'file', label: '파일', ...toBar(file, total) },
  { id: 'form', label: '구글 폼', ...toBar(form, total) },
]

// 가장 긴 숫자의 글자 수. 막대 옆에 숫자가 들어갈 자리를 남기거나, 칸보다 긴 숫자를 줄이는 데 쓴다.
export const getLongestValue = (items) => Math.max(0, ...items.map(({ value }) => value.length))
