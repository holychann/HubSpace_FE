import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getBarRatio,
  getCompositionBars,
  getLongestValue,
  getMonthlyBars,
  getMonthlyNote,
  getOverviewKpis,
  getTopPageBars,
} from './overviewStats.js'

test('핵심 숫자 네 칸은 천 단위 쉼표와 단위, 최근 7일의 수를 보인다', () => {
  const kpis = getOverviewKpis({
    members: { total: 1042, joinedLast7Days: 3 },
    activePages: { total: 18, createdLast7Days: 0 },
    views: { total: 1234567, last7Days: 1310 },
    people: { total: 5210 },
  })
  assert.deepEqual(kpis, [
    { label: '회원', value: '1,042', unit: '명', note: '최근 7일 3명 가입' },
    { label: '진행 중인 조회 페이지', value: '18', unit: '개', note: '최근 7일 0개 생성' },
    { label: '누적 조회', value: '1,234,567', unit: '회', note: '최근 7일 1,310회' },
    { label: '누적 인원', value: '5,210', unit: '명', note: '명단과 응답을 더한 수' },
  ])
})

test('막대 길이는 0~1 이고, 0 이거나 견줄 값이 없으면 0 이다', () => {
  assert.equal(getBarRatio(5, 10), 0.5)
  assert.equal(getBarRatio(10, 10), 1)
  assert.equal(getBarRatio(12, 10), 1)
  assert.equal(getBarRatio(0, 10), 0)
  assert.equal(getBarRatio(0, 0), 0)
  assert.equal(getBarRatio(3, 0), 0)
  for (const value of [undefined, null, NaN, Infinity, -3]) assert.equal(getBarRatio(value, 10), 0)
  for (const max of [undefined, NaN]) assert.equal(getBarRatio(3, max), 0)
})

test('이번 달이 며칠까지인지 앞의 0 없이 적는다', () => {
  assert.equal(getMonthlyNote('2026-12-23'), '최근 6개월, 12월은 23일까지')
  assert.equal(getMonthlyNote('2027-01-05'), '최근 6개월, 1월은 5일까지')
  assert.equal(getMonthlyNote('2028-02-29'), '최근 6개월, 2월은 29일까지')
})

test('오늘을 읽을 수 없으면 며칠까지인지 빼고 적는다', () => {
  const values = [null, undefined, '', 'bad', 20261223, {}, '2026-12', '2026-13-40', '2026-00-10', '2026-12-00', '2026-02-29']
  for (const value of values) assert.equal(getMonthlyNote(value), '최근 6개월', String(value))
})

test('월별 두 그래프는 같은 기준으로 견주고, 달은 앞의 0 없이 적는다', () => {
  const { joinedMembers, createdPages } = getMonthlyBars([
    { month: '2026-09', joinedMembers: 6, createdPages: 0 },
    { month: '2026-12', joinedMembers: 0, createdPages: 1200 },
    { month: '2027-01', joinedMembers: 300, createdPages: 6 },
  ])
  assert.deepEqual(joinedMembers, [
    { month: '9월', value: '6', ratio: 0.005 },
    { month: '12월', value: '0', ratio: 0 },
    { month: '1월', value: '300', ratio: 0.25 },
  ])
  assert.deepEqual(createdPages, [
    { month: '9월', value: '0', ratio: 0 },
    { month: '12월', value: '1,200', ratio: 1 },
    { month: '1월', value: '6', ratio: 0.005 },
  ])
})

test('값이나 달이 하나 빠져도 나머지 막대는 그대로 그린다', () => {
  const { joinedMembers, createdPages } = getMonthlyBars([
    { month: '2026-11', joinedMembers: 5, createdPages: 10 },
    { month: '2026-12', createdPages: NaN },
    { month: null, joinedMembers: -4, createdPages: Infinity },
    { month: '2026-13', joinedMembers: 10, createdPages: 0 },
  ])
  assert.deepEqual(joinedMembers, [
    { month: '11월', value: '5', ratio: 0.5 },
    { month: '12월', value: '-', ratio: 0 },
    { month: '-', value: '-4', ratio: 0 },
    { month: '-', value: '10', ratio: 1 },
  ])
  assert.deepEqual(createdPages.map(({ value, ratio }) => [value, ratio]), [['10', 1], ['-', 0], ['-', 0], ['0', 0]])
})

test('모든 달이 0 이면 막대가 없다', () => {
  const { joinedMembers, createdPages } = getMonthlyBars([{ month: '2026-12', joinedMembers: 0, createdPages: 0 }])
  assert.deepEqual([...joinedMembers, ...createdPages].map(({ ratio }) => ratio), [0, 0])
})

test('조회가 많은 페이지는 가장 큰 값을 기준으로 그리고 상세로 잇는다', () => {
  assert.deepEqual(
    getTopPageBars([
      { id: '812345678901234567', title: '2학기 학생회비 납부 확인', viewCount: 2000 },
      { id: '812345678901234566', title: '개강총회 신청 확인', viewCount: 500 },
    ]),
    [
      {
        id: '812345678901234567',
        label: '2학기 학생회비 납부 확인',
        path: '/admin/pages/812345678901234567',
        value: '2,000',
        ratio: 1,
      },
      {
        id: '812345678901234566',
        label: '개강총회 신청 확인',
        path: '/admin/pages/812345678901234566',
        value: '500',
        ratio: 0.25,
      },
    ],
  )
  assert.deepEqual(getTopPageBars([]), [])
})

test('조회 수가 빠진 페이지가 있어도 나머지 페이지의 막대는 그린다', () => {
  const bars = getTopPageBars([
    { id: '3', title: '가', viewCount: 200 },
    { id: '2', title: '나' },
    { id: '1', title: '다', viewCount: 50 },
  ])
  assert.deepEqual(bars.map(({ value, ratio }) => [value, ratio]), [['200', 1], ['-', 0], ['50', 0.25]])
})

test('조회 페이지 구성은 전체를 기준으로 상태 세 줄과 형식 두 줄을 그린다', () => {
  assert.deepEqual(getCompositionBars({ total: 16, active: 4, closed: 10, deleted: 2, file: 16, form: 0 }), [
    { id: 'active', label: '진행 중', value: '4', ratio: 0.25 },
    { id: 'closed', label: '종료', value: '10', ratio: 0.625 },
    { id: 'deleted', label: '삭제', value: '2', ratio: 0.125 },
    { id: 'file', label: '파일', value: '16', ratio: 1 },
    { id: 'form', label: '구글 폼', value: '0', ratio: 0 },
  ])
  const empty = getCompositionBars({ total: 0, active: 0, closed: 0, deleted: 0, file: 0, form: 0 })
  assert.ok(empty.every(({ ratio, value }) => ratio === 0 && value === '0'))
})

test('삭제된 페이지 수를 읽을 수 없으면 그 줄만 비우고 나머지는 그대로 그린다', () => {
  for (const deleted of [undefined, null, NaN]) {
    const bars = getCompositionBars({ total: 16, active: 4, closed: 12, deleted, file: 16, form: 0 })
    assert.deepEqual(
      bars.map(({ id, value, ratio }) => [id, value, ratio]),
      [['active', '4', 0.25], ['closed', '12', 0.75], ['deleted', '-', 0], ['file', '16', 1], ['form', '0', 0]],
    )
  }
})

test('가장 긴 숫자의 글자 수를 센다', () => {
  assert.equal(getLongestValue([{ value: '1,930' }, { value: '243' }]), 5)
  assert.equal(getLongestValue([]), 0)
})
