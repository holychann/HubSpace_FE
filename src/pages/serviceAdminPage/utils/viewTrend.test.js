import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  closeTooltip,
  fitsInGap,
  formatMonthDay,
  formatSpokenDay,
  formatTooltipDay,
  getAxisDays,
  getPointAt,
  getPointByKey,
  getRecordedRanges,
  getTicks,
  getTooltipSide,
  getTrendChart,
  NO_SELECTION,
  selectPoint,
} from './viewTrend.js'

// 2026-11-24 부터 12-23 까지 30일
const DATES = Array.from({ length: 30 }, (_, index) =>
  new Date(Date.UTC(2026, 10, 24 + index)).toISOString().slice(0, 10),
)
const toDays = (views) => DATES.map((date, index) => ({ date, views: views[index] }))
const chartOf = (views, recordStartDate = null) => getTrendChart({ recordStartDate, days: toDays(views) })

const NONE = Array(30).fill(null)
// 12.19 부터 기록했다.
const EARLY = [...Array(25).fill(null), 47, 24, 0, 27, 15]
const FULL = Array.from({ length: 30 }, (_, index) => (index === 21 ? 148 : index))

const assertDrawable = ({ ticks, points, lines, axisDays }) => {
  for (const { y } of ticks) assert.ok(y >= 0 && y <= 1)
  for (const { x, y } of points) {
    assert.ok(x >= 0 && x <= 1)
    assert.ok(y === null || (y >= 0 && y <= 1))
  }
  for (const { x } of axisDays) assert.ok(x >= 0 && x <= 1)
  for (const { line, area } of lines) assert.doesNotMatch(line + area, /NaN|Infinity|undefined/)
}

test('날짜는 월·일과 요일로 적고, 모르는 모양이면 - 로 둔다', () => {
  assert.equal(formatMonthDay('2026-12-05'), '12.05')
  assert.equal(formatTooltipDay('2026-12-15'), '12.15 화요일')
  assert.equal(formatSpokenDay('2026-12-05'), '12월 5일 토요일')
  assert.equal(formatTooltipDay('2027-01-01'), '01.01 금요일')
  assert.equal(formatTooltipDay('2028-02-29'), '02.29 화요일')
  for (const value of [null, undefined, '', '2026-12', '2026-12-15T00:00:00', '2026-13-40', '2026-02-30']) {
    assert.equal(formatMonthDay(value), '-')
    assert.equal(formatTooltipDay(value), '-')
    assert.equal(formatSpokenDay(value), '-')
  }
})

test('요일은 기기 시간대가 달라도 같다', () => {
  const script = `import { formatTooltipDay } from ${JSON.stringify(new URL('./viewTrend.js', import.meta.url).href)}
    process.stdout.write(['2026-12-15', '2027-03-14', '2026-11-01'].map(formatTooltipDay).join(','))`
  for (const TZ of ['Asia/Seoul', 'UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
    const { stdout } = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ },
      encoding: 'utf8',
    })
    assert.equal(stdout, '12.15 화요일,03.14 일요일,11.01 일요일', TZ)
  }
})

test('세로축은 0 부터 같은 간격의 눈금 네 개다', () => {
  const cases = [
    [148, [0, 50, 100, 150]],
    [150, [0, 50, 100, 150]],
    [47, [0, 20, 40, 60]],
    [151, [0, 60, 120, 180]],
    [3, [0, 1, 2, 3]],
    [4, [0, 2, 4, 6]],
    [30, [0, 10, 20, 30]],
    [3000, [0, 1000, 2000, 3000]],
    [123456, [0, 50000, 100000, 150000]],
  ]
  for (const [max, ticks] of cases) assert.deepEqual(getTicks([0, null, max]), ticks, String(max))
})

test('가장 큰 값은 늘 눈금 안에 들고, 위에 빈 자리가 절반을 넘지 않는다', () => {
  for (let max = 3; max < 3000; max += 1) {
    const ticks = getTicks([max])
    assert.ok(ticks[3] >= max && ticks[3] <= max * 2, `${max}: ${ticks}`)
    assert.ok(ticks.every(Number.isInteger))
  }
})

test('기록이 없거나 모두 0 이어도 눈금은 0~3 이다', () => {
  for (const values of [[], NONE, Array(30).fill(0), [null, 0]]) assert.deepEqual(getTicks(values), [0, 1, 2, 3])
})

test('이어서 기록된 구간만 나눈다', () => {
  const rangesOf = (views) => getRecordedRanges(views.map((value) => ({ views: value })))
  assert.deepEqual(rangesOf([]), [])
  assert.deepEqual(rangesOf([null, null]), [])
  assert.deepEqual(rangesOf([0, 0, 0]), [[0, 2]])
  assert.deepEqual(rangesOf([null, null, 5]), [[2, 2]])
  assert.deepEqual(rangesOf([1, null, 0, 3, null, 2]), [[0, 0], [2, 3], [5, 5]])
})

test('기록이 하나도 없으면 선과 면을 그리지 않고 기록이 없다고 알린다', () => {
  const chart = chartOf(NONE)
  assertDrawable(chart)
  assert.deepEqual([chart.lines, chart.singles, chart.recorded], [[], [], []])
  assert.deepEqual(chart.note, { text: '아직 기록된 조회가 없어요', end: 1 })
})

test('기록을 시작한 뒤만 그리고, 없는 구간에 시작한 날을 적는다', () => {
  const chart = chartOf(EARLY, '2026-12-19')
  assertDrawable(chart)
  assert.equal(chart.lines.length, 1)
  // 눈금 끝이 60 이라 47 은 위에서 21.667% 자리다.
  assert.equal(chart.lines[0].line, 'M86.207 21.667L89.655 60L93.103 100L96.552 55L100 75')
  assert.equal(chart.lines[0].area, `${chart.lines[0].line}L100 100L86.207 100Z`)
  assert.equal(chart.points[24].y, null)
  assert.deepEqual(chart.note, { text: '12.19부터 기록하고 있어요', end: 25 / 29 })
})

test('기록이 하루뿐이면 선 대신 점으로 보인다', () => {
  const chart = chartOf([...Array(29).fill(null), 12], '2026-12-23')
  assertDrawable(chart)
  assert.deepEqual(chart.lines, [])
  assert.deepEqual(chart.singles, [{ index: 29, date: '2026-12-23', views: 12, x: 1, y: 0 }])
  assert.deepEqual(chart.note, { text: '12.23부터 기록하고 있어요', end: 1 })
})

test('모두 0 이면 바닥에 붙은 선을 그린다', () => {
  const chart = chartOf(Array(30).fill(0), '2026-11-01')
  assertDrawable(chart)
  assert.ok(chart.points.every(({ y }) => y === 1))
  assert.equal(chart.lines.length, 1)
  assert.equal(chart.note, null)
})

test('수가 아닌 조회 수는 그날만 건너뛰고 좌표를 깨뜨리지 않는다', () => {
  for (const broken of [undefined, NaN, Infinity, -Infinity, '12']) {
    const views = [...FULL]
    views[10] = broken
    const chart = chartOf(views, '2026-10-01')
    assertDrawable(chart)
    assert.equal(chart.lines.length, 2, String(broken))
    assert.equal(chart.recorded.length, 29)
    assert.equal(chart.points[10].views, null)
    assert.deepEqual(chart.ticks.map(({ value }) => value), [0, 50, 100, 150])
    // 기록을 시작하기 전(null)이 아니므로 시작한 날을 알리지 않는다.
    assert.equal(chart.note, null)
  }
  const chart = chartOf(Array(30).fill(undefined), null)
  assertDrawable(chart)
  assert.deepEqual([chart.lines, chart.recorded], [[], []])
  assert.equal(chart.note.text, '아직 기록된 조회가 없어요')
})

test('음수는 0 으로 보고 바닥 아래로 그리지 않는다', () => {
  const chart = chartOf([-5, ...FULL.slice(1)], '2026-10-01')
  assertDrawable(chart)
  assert.deepEqual([chart.points[0].views, chart.points[0].y], [0, 1])
  assert.equal(chart.lines.length, 1)
  assertDrawable(chartOf(Array(30).fill(-1), '2026-10-01'))
})

test('기록을 시작한 날을 읽을 수 없으면 처음 기록된 날을 적는다', () => {
  for (const recordStartDate of [null, undefined, 'bad', '2026-13-40']) {
    assert.equal(chartOf(EARLY, recordStartDate).note.text, '12.19부터 기록하고 있어요')
  }
})

test('30일을 모두 기록했으면 안내를 숨긴다', () => {
  const chart = chartOf(FULL, '2026-10-01')
  assertDrawable(chart)
  assert.equal(chart.recorded.length, 30)
  assert.equal(chart.lines.length, 1)
  assert.equal(chart.note, null)
  assert.deepEqual(chart.ticks.map(({ label }) => label), ['0', '50', '100', '150'])
})

test('큰 수의 눈금에는 쉼표를 넣는다', () => {
  const chart = chartOf(Array(30).fill(123456), '2026-10-01')
  assertDrawable(chart)
  assert.deepEqual(chart.ticks.map(({ label }) => label), ['0', '50,000', '100,000', '150,000'])
})

test('날짜가 하나이거나 없어도 셈이 깨지지 않는다', () => {
  assertDrawable(getTrendChart({ recordStartDate: null, days: [] }))
  assertDrawable(getTrendChart({ recordStartDate: '2026-12-23', days: [{ date: '2026-12-23', views: 3 }] }))
})

test('가로축에는 5일 간격과 마지막 날을, 좁은 화면에는 셋만 적는다', () => {
  const labels = chartOf(FULL).axisDays
  assert.deepEqual(
    labels.map(({ label }) => label),
    ['11.24', '11.29', '12.04', '12.09', '12.14', '12.19', '12.23'],
  )
  assert.deepEqual(
    labels.filter(({ isCompact }) => isCompact).map(({ label }) => label),
    ['11.24', '12.09', '12.23'],
  )
  assert.deepEqual(getAxisDays(30).map(({ index }) => index), [0, 5, 10, 15, 20, 25, 29])
  assert.deepEqual(getAxisDays(0), [])
  assert.deepEqual(getAxisDays(1).map(({ index }) => index), [0])
})

test('가리킨 자리에서 가장 가까운 날을 고르고, 기록이 없는 날은 고르지 않는다', () => {
  const { points } = chartOf(EARLY, '2026-12-19')
  assert.equal(getPointAt(points, 1).date, '2026-12-23')
  assert.equal(getPointAt(points, 1.2).date, '2026-12-23')
  assert.equal(getPointAt(points, 25.4 / 29).date, '2026-12-19')
  // 0회인 날은 기록이 있는 날이다.
  assert.equal(getPointAt(points, 27 / 29).views, 0)
  assert.equal(getPointAt(points, 24.4 / 29), null)
  assert.equal(getPointAt(points, -1), null)
  assert.equal(getPointAt(points, NaN), null)
  assert.equal(getPointAt([], 0.5), null)
})

test('키보드로는 기록이 있는 날만 오가고 끝에서 멈춘다', () => {
  const { recorded } = chartOf([1, null, 2, ...Array(27).fill(null)], '2026-11-24')
  const [first, last] = recorded
  assert.equal(getPointByKey(recorded, first, 'ArrowRight'), last)
  assert.equal(getPointByKey(recorded, last, 'ArrowRight'), last)
  assert.equal(getPointByKey(recorded, last, 'ArrowLeft'), first)
  assert.equal(getPointByKey(recorded, first, 'ArrowDown'), first)
  assert.equal(getPointByKey(recorded, first, 'ArrowUp'), last)
  assert.equal(getPointByKey(recorded, last, 'Home'), first)
  assert.equal(getPointByKey(recorded, first, 'End'), last)
  assert.equal(getPointByKey(recorded, first, 'Tab'), undefined)
})

test('말풍선만 닫으면 고른 날이 남아 다음 화살표 키가 그날에서 이어진다', () => {
  const { recorded } = chartOf(FULL, '2026-10-01')
  const last = recorded.at(-1)
  const home = selectPoint(NO_SELECTION, getPointByKey(recorded, last, 'Home'))
  assert.deepEqual(home, { index: 0, isOpen: true })

  const closed = closeTooltip(home, { keepsDay: true })
  assert.deepEqual(closed, { index: 0, isOpen: false })
  const next = selectPoint(closed, getPointByKey(recorded, recorded[closed.index], 'ArrowRight'))
  assert.deepEqual(next, { index: 1, isOpen: true })

  assert.equal(closeTooltip(next, { keepsDay: false }), NO_SELECTION)
})

test('고른 날과 말풍선이 그대로면 같은 값을 돌려준다', () => {
  const open = selectPoint(NO_SELECTION, { index: 3 })
  assert.equal(selectPoint(open, { index: 3 }), open)
  const closed = closeTooltip(open, { keepsDay: true })
  assert.equal(closeTooltip(closed, { keepsDay: true }), closed)
  assert.deepEqual(selectPoint(closed, { index: 3 }), open)
})

test('말풍선은 넓은 쪽으로 펼쳐 양 끝에서 잘리지 않는다', () => {
  assert.equal(getTooltipSide(0), 'right')
  assert.equal(getTooltipSide(1), 'left')

  // 가장 좁은 화면(320px)의 그래프 폭과, 여섯 자리 수가 든 말풍선(점과의 간격 포함)
  const plotWidth = 220
  const tooltipWidth = 12 + 88
  for (let index = 0; index < 30; index += 1) {
    const x = index / 29
    const edge = x * plotWidth + (getTooltipSide(x) === 'left' ? -tooltipWidth : tooltipWidth)
    assert.ok(edge >= 0 && edge <= plotWidth, `${index}: ${edge}`)
  }
})

test('기록이 없는 구간이 좁으면 안내를 그 안에 두지 않는다', () => {
  const { note } = chartOf(EARLY, '2026-12-19')
  assert.equal(fitsInGap(note, 1104), true)
  assert.equal(fitsInGap(note, 310), true)
  assert.equal(fitsInGap({ end: 5 / 29 }, 1104), true)
  assert.equal(fitsInGap({ end: 5 / 29 }, 310), false)
})
