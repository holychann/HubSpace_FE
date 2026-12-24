// 현황의 조회 추이 그래프를 셈한다. 자리는 모두 그래프 영역에서의 비율(0~1)이라 화면 폭과 관계없다.
// 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { formatCount, parseDay } from './serviceAdminFormat.js'

const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']

// 기기 시간대에 따라 하루 밀리지 않게 UTC 로만 셈한다.
const getWeekday = ({ year, month, day }) =>
  WEEKDAYS[new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay()]

// '12.15'
export const formatMonthDay = (date) => {
  const parsed = parseDay(date)
  return parsed ? `${parsed.month}.${parsed.day}` : '-'
}

// 말풍선에 쓰는 '12.15 화요일'
export const formatTooltipDay = (date) => {
  const parsed = parseDay(date)
  return parsed ? `${formatMonthDay(date)} ${getWeekday(parsed)}` : '-'
}

// 화면 낭독기가 읽는 '12월 15일 화요일'
export const formatSpokenDay = (date) => {
  const parsed = parseDay(date)
  return parsed ? `${Number(parsed.month)}월 ${Number(parsed.day)}일 ${getWeekday(parsed)}` : '-'
}

const INTERVALS = 3
const NICE_STEPS = [1, 2, 3, 4, 5, 6, 8, 10]

// 0 부터 같은 간격의 눈금 네 개. 조회 수는 정수라 간격은 1 보다 작아지지 않고, 기록이 없거나 모두 0 이면 0~3 이다.
export const getTicks = (values) => {
  const max = Math.max(0, ...values.filter(Number.isFinite))
  const minStep = Math.max(1, max / INTERVALS)
  const unit = 10 ** Math.floor(Math.log10(minStep))
  const step = NICE_STEPS.find((nice) => nice * unit >= minStep) * unit
  return Array.from({ length: INTERVALS + 1 }, (_, index) => index * step)
}

// 이어서 기록된 구간들의 [첫 자리, 끝 자리]
export const getRecordedRanges = (days) => {
  const ranges = []
  days.forEach(({ views }, index) => {
    if (views === null) return
    const last = ranges.at(-1)
    if (last && last[1] === index - 1) last[1] = index
    else ranges.push([index, index])
  })
  return ranges
}

const LABEL_INTERVAL = 5

// 가로축에 날짜를 적는 자리. 5일 간격에 마지막 날을 더한다. 좁은 화면에는 처음·가운데·마지막만 남긴다(isCompact).
export const getAxisDays = (count) => {
  if (count === 0) return []
  const last = count - 1
  const middle = Math.round(last / 2 / LABEL_INTERVAL) * LABEL_INTERVAL
  const indexes = []
  // 마지막 날과 겹쳐 보이는 자리는 비운다.
  for (let index = 0; last - index >= LABEL_INTERVAL - 1; index += LABEL_INTERVAL) indexes.push(index)
  return [...indexes, last].map((index) => ({
    index,
    isCompact: index === 0 || index === middle || index === last,
  }))
}

const getNote = ({ recordStartDate, days, first }) => {
  if (first && !days.some(({ views }) => views === null)) return null
  // 시작한 날을 읽을 수 없으면 처음 기록된 날을 적는다.
  const startDate = [recordStartDate, first?.date].find(parseDay)
  return {
    text: startDate ? `${formatMonthDay(startDate)}부터 기록하고 있어요` : '아직 기록된 조회가 없어요',
    // 기록이 없는 구간의 끝. 문구를 0 에서 여기까지의 가운데에 둔다.
    end: first ? first.x : 1,
  }
}

// 그릴 수 있는 조회 수. 수가 아닌 값은 그날을 건너뛰게 null 로, 음수는 바닥 아래로 내려가지 않게 0 으로 바꾼다.
const toViews = (views) => (Number.isFinite(views) ? Math.max(0, views) : null)

// SVG 좌표. viewBox 를 0~100 으로 두고 그래프 영역에 맞춰 늘인다.
const toCoordinate = (ratio) => Number((ratio * 100).toFixed(3))
const toPath = (points) =>
  points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${toCoordinate(x)} ${toCoordinate(y)}`).join('')

/** viewTrend 는 API 계약 7.1절의 모양이다. days 의 views 가 null 이면 기록을 시작하기 전이라 그리지 않는다. */
export const getTrendChart = ({ recordStartDate, days }) => {
  const toX = (index) => (days.length > 1 ? index / (days.length - 1) : 0)
  const values = days.map(({ views }) => toViews(views))
  const ticks = getTicks(values)
  const top = ticks.at(-1)

  const points = days.map(({ date }, index) => ({
    index,
    date,
    views: values[index],
    x: toX(index),
    y: values[index] === null ? null : 1 - values[index] / top,
  }))
  const recorded = points.filter(({ views }) => views !== null)
  const ranges = getRecordedRanges(points)

  return {
    ticks: ticks.map((value) => ({ value, label: formatCount(value), y: 1 - value / top })),
    points,
    recorded,
    // 하루짜리 구간은 선이 되지 않아 점으로 보인다.
    lines: ranges
      .filter(([start, end]) => start < end)
      .map(([start, end]) => {
        const line = toPath(points.slice(start, end + 1))
        return { line, area: `${line}L${toCoordinate(toX(end))} 100L${toCoordinate(toX(start))} 100Z` }
      }),
    singles: ranges.filter(([start, end]) => start === end).map(([start]) => points[start]),
    axisDays: getAxisDays(days.length).map(({ index, isCompact }) => ({
      isCompact,
      x: toX(index),
      label: formatMonthDay(days[index].date),
    })),
    note: getNote({ recordStartDate, days, first: recorded[0] }),
  }
}

// 가리킨 자리(그래프 영역에서의 비율)에서 가장 가까운 날. 기록이 없는 날이면 null.
export const getPointAt = (points, ratio) => {
  if (points.length === 0 || !Number.isFinite(ratio)) return null
  const index = Math.round(Math.min(1, Math.max(0, ratio)) * (points.length - 1))
  return points[index].views === null ? null : points[index]
}

// 키보드로 옮겨 갈 날. 기록이 있는 날만 오가고, 이 그래프에 뜻이 없는 키면 undefined.
export const getPointByKey = (recorded, current, key) => {
  const position = recorded.findIndex(({ index }) => index === current.index)
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return recorded[Math.min(position + 1, recorded.length - 1)]
    case 'ArrowLeft':
    case 'ArrowDown':
      return recorded[Math.max(position - 1, 0)]
    case 'Home':
      return recorded[0]
    case 'End':
      return recorded.at(-1)
    default:
      return undefined
  }
}

// 고른 날과 말풍선은 따로 기억한다. 말풍선만 닫으면 고른 날이 남아 다음 화살표 키가 그날에서 이어진다.
export const NO_SELECTION = { index: null, isOpen: false }
// 달라진 것이 없으면 받은 값을 그대로 돌려줘 포인터가 조금씩 움직일 때마다 다시 그리지 않게 한다.
export const selectPoint = (selection, { index }) =>
  selection.isOpen && selection.index === index ? selection : { index, isOpen: true }
export const closeTooltip = (selection, { keepsDay }) => {
  if (!keepsDay) return NO_SELECTION
  return selection.isOpen ? { ...selection, isOpen: false } : selection
}

// 말풍선은 점의 왼쪽에, 왼쪽 절반에서는 오른쪽에 둔다. 넓은 쪽으로 펼치고, 그래도 모자라면 CSS 가 그래프 안으로 민다.
export const getTooltipSide = (x) => (x > 0.5 ? 'left' : 'right')

// '12.19부터 기록하고 있어요'(143px)의 양옆에 8px 를 둔 폭
const NOTE_WIDTH = 160

// 기록이 없는 구간에 안내 문구가 들어가는지. 좁으면 선과 겹치므로 그래프 위로 뺀다.
export const fitsInGap = ({ end }, plotWidth) => end * plotWidth >= NOTE_WIDTH
