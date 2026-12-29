import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getPageKpis } from './pageKpi.js'

const NOW = new Date(2026, 11, 24, 23, 30)
const PAGE = {
  type: 'FORM',
  status: 'ACTIVE',
  count: 86,
  viewCount: 1284,
  activeUntil: '2027-01-08T09:00:11.12',
  closedAt: null,
}
const kpisOf = (overrides) => getPageKpis({ ...PAGE, ...overrides }, NOW)

test('진행 중인 구글 폼 페이지는 응답·조회 수·자동 종료까지를 보인다', () => {
  assert.deepEqual(kpisOf(), [
    { label: '응답', value: '86', unit: '건' },
    { label: '조회 수', value: '1,284', unit: '회' },
    { label: '자동 종료까지', value: '15', unit: '일' },
  ])
})

test('인원의 이름과 단위는 형식을 따르고, 모르는 형식이면 인원으로 부른다', () => {
  assert.deepEqual(kpisOf({ type: 'FILE', count: 1248 })[0], { label: '명단', value: '1,248', unit: '명' })
  assert.deepEqual(kpisOf({ type: 'FORM', count: 0 })[0], { label: '응답', value: '0', unit: '건' })
  assert.deepEqual(kpisOf({ type: 'SOMETHING_NEW' })[0], { label: '인원', value: '86', unit: '명' })
})

test('남은 날은 시각이 아니라 날짜로 센다', () => {
  const remaining = (activeUntil) => kpisOf({ activeUntil })[2]
  assert.deepEqual(remaining('2026-12-25T00:00:01'), { label: '자동 종료까지', value: '1', unit: '일' })
  // 오늘 23:30 이라 예정 시각은 지났지만 아직 종료 처리 전이다.
  assert.deepEqual(remaining('2026-12-24T09:00:11'), { label: '자동 종료까지', value: '오늘', unit: null })
  assert.deepEqual(remaining('2026-12-23T23:59:59'), { label: '자동 종료까지', value: '곧 종료', unit: null })
  assert.deepEqual(remaining('2030-12-24T09:00:11'), { label: '자동 종료까지', value: '1,461', unit: '일' })
})

test('예정일이 없는 옛 페이지는 - 로 보인다', () => {
  for (const activeUntil of [null, undefined, 'abc']) {
    assert.deepEqual(kpisOf({ activeUntil })[2], { label: '자동 종료까지', value: '-', unit: null })
  }
})

test('종료한 페이지는 남은 날 대신 종료일을 보인다', () => {
  const closed = { status: 'CLOSED', activeUntil: '2027-01-08T09:00:11' }
  assert.deepEqual(kpisOf({ ...closed, closedAt: '2026-12-20T14:20:31' })[2], {
    label: '종료일',
    value: '2026.12.20',
    unit: null,
  })
  assert.deepEqual(kpisOf({ ...closed, closedAt: null })[2], { label: '종료일', value: '-', unit: null })
})

test('삭제된 페이지는 종료일이 있어도 삭제일을 보인다', () => {
  const deleted = { status: 'DELETED', activeUntil: '2027-01-08T09:00:11', closedAt: '2026-12-20T14:20:31' }
  assert.deepEqual(kpisOf({ ...deleted, deletedAt: '2026-12-22T10:05:00.5' }), [
    { label: '응답', value: '86', unit: '건' },
    { label: '조회 수', value: '1,284', unit: '회' },
    { label: '삭제일', value: '2026.12.22', unit: null },
  ])
  assert.deepEqual(kpisOf({ ...deleted, deletedAt: null })[2], { label: '삭제일', value: '-', unit: null })
})

test('모르는 상태면 날짜를 넘겨짚지 않는다', () => {
  const kpi = kpisOf({
    status: 'SOMETHING_NEW',
    closedAt: '2026-12-20T14:20:31',
    deletedAt: '2026-12-22T10:05:00',
  })[2]
  assert.deepEqual(kpi, { label: '종료일', value: '-', unit: null })
})
