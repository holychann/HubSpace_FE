// node --test 로 실행한다. 빠지는 행의 기준은 백엔드 FileDatasetParser#isSearchable 과 같아야 한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findUnsearchableRows, getUnsearchableRowNotice } from './csvUnsearchableRows.js'

const HEADERS = ['이름', '학번', '전화번호', '학년', '비고', '금액']

const row = (rowNumber, ...cells) => ({ rowNumber, cells })

// 신청자 4명(3행은 학번 없음)과 명단 아래의 합계 행 2개
const ROWS = [
  row(2, '홍길동', '2026001', '010-1111-2222', '1 학년', '', '25000'),
  row(3, '김철수', '', '010-3333-4444', '2 학년', '', '25000'),
  row(4, '박영희', '2026003', '010-5555-6666', '3 학년', '', '25000'),
  row(5, '이민수', '2026004', '', '4 학년', '', '25000'),
  row(7, '', '', '', '', '총 납부금액', '100000'),
  row(8, '', '', '', '', '지원금', '300000'),
]

const find = (searchColumns, rows = ROWS) => findUnsearchableRows({ headers: HEADERS, rows, searchColumns })

const missing = (...rowNumbers) => rowNumbers.map((rowNumber) => ({ rowNumber, columns: ['학번'] }))

test('조회 항목 값이 하나라도 빈 행은 저장할 행 수에서 빠진다', () => {
  assert.equal(find(['이름', '학번']).searchableCount, 3)
  assert.equal(find(['이름', '학년']).searchableCount, 4)
  assert.equal(find(['이름', '학번', '전화번호']).searchableCount, 2)
})

test('신청자로 보이는 행만 비어 있는 항목과 함께 알리고 합계 행은 알리지 않는다', () => {
  assert.deepEqual(find(['이름', '학번']).missingRows, [{ rowNumber: 3, columns: ['학번'] }])
  assert.deepEqual(find(['이름', '학년']).missingRows, [])
  assert.deepEqual(find(['이름', '학번', '전화번호']).missingRows, [
    { rowNumber: 3, columns: ['학번'] },
    { rowNumber: 5, columns: ['전화번호'] },
  ])
})

test('조회 항목이 모두 비어도 칸이 절반 이상 차 있으면 신청자 행으로 보고 알린다', () => {
  const rows = [
    row(2, '홍길동', '2026001', '010-1111-2222', '1 학년', '', '25000'),
    row(3, '김철수', '', '', '2 학년', '', '25000'),
    row(5, '', '', '', '', '총 납부금액', '50000'),
  ]

  const result = find(['학번', '전화번호'], rows)

  assert.equal(result.searchableCount, 1)
  assert.deepEqual(result.missingRows, [{ rowNumber: 3, columns: ['학번', '전화번호'] }])
})

test('체크하지 않은 체크박스만 든 행은 알리지 않는다', () => {
  const applicant = row(2, '홍길동', '2026001', '010-1111-2222', '1 학년', '', '25000')
  const findIn = (...cells) => find(['이름', '학번'], [applicant, row(3, '', '', ...cells)])

  for (const cells of [
    ['FALSE', 'FALSE', 'FALSE', 'FALSE'],
    [' FALSE ', '\tFALSE', 'FALSE\n', 'FALSE'],
    ['FALSE', 'FALSE', '납부', '25000'],
  ]) {
    assert.deepEqual(findIn(...cells), { searchableCount: 1, missingRows: [] }, String(cells))
  }

  // 체크한 칸과 사람이 적은 글자는 지금처럼 채운 칸으로 센다.
  for (const cells of [
    ['TRUE', 'TRUE', 'TRUE', 'FALSE'],
    ['false', 'false', 'false', ''],
  ]) {
    assert.deepEqual(
      findIn(...cells),
      { searchableCount: 1, missingRows: [{ rowNumber: 3, columns: ['이름', '학번'] }] },
      String(cells),
    )
  }

  // 조회 항목이 하나라도 있으면 나머지 칸과 관계없이 알리고, 조회 항목의 FALSE 는 값으로 본다.
  const rows = [
    row(2, '홍길동', '', 'FALSE', 'FALSE', 'FALSE', 'FALSE'),
    row(3, 'FALSE', '2026002', 'FALSE', 'FALSE', 'FALSE', 'FALSE'),
  ]
  assert.deepEqual(find(['이름', '학번'], rows), { searchableCount: 1, missingRows: missing(2) })
})

test('공백이나 제어 문자뿐인 값도 백엔드처럼 빈 값으로 본다', () => {
  const rows = [
    row(2, '홍길동', '　', '1', '1', '1', '1'),
    row(3, '김철수', ' \u0001 ', '1', '1', '1', '1'),
    row(4, '박영희', '-', '1', '1', '1', '1'),
  ]

  const result = find(['이름', '학번'], rows)

  assert.equal(result.searchableCount, 1)
  assert.deepEqual(result.missingRows, missing(2, 3))
})

test('조회 항목을 2~3개로 올바르게 고르지 않았으면 검사하지 않는다', () => {
  assert.equal(find([]), null)
  assert.equal(find(['학번']), null)
  assert.equal(find(['학번', '학번']), null)
  assert.equal(find(['이름', '없는 항목']), null)
})

test('안내 문구는 행 수에 따라 행 번호를 줄여 쓴다', () => {
  const lead = (missingRows) => getUnsearchableRowNotice({ searchableCount: 0, missingRows }).emphasis

  assert.equal(lead(missing(17)), '17행은 학번이 비어 있어 조회할 수 없어요.')
  assert.equal(lead(missing(17, 42)), '17행, 42행은 학번이 비어 있어 조회할 수 없어요.')
  assert.equal(
    lead(missing(17, 42, 55)),
    '17행, 42행 등 3개 행은 학번이 비어 있어 조회할 수 없어요.',
  )
  assert.equal(
    lead(missing(17, 42, 55, 60, 61)),
    '17행, 42행 등 5개 행은 학번이 비어 있어 조회할 수 없어요.',
  )
  // 행 번호는 시트와 엑셀에 보이는 대로 두고, 행 수에만 천 단위 쉼표를 넣는다.
  assert.equal(
    lead(missing(...Array.from({ length: 1200 }, (_, i) => 1500 + i))),
    '1500행, 1501행 등 1,200개 행은 학번이 비어 있어 조회할 수 없어요.',
  )
})

test('안내 문구의 조사는 항목 이름의 받침을 따른다', () => {
  const lead = (column) =>
    getUnsearchableRowNotice({ searchableCount: 0, missingRows: [{ rowNumber: 17, columns: [column] }] })
      .emphasis

  assert.equal(lead('전화번호'), '17행은 전화번호가 비어 있어 조회할 수 없어요.')
  assert.equal(lead('Email'), '17행은 Email이(가) 비어 있어 조회할 수 없어요.')
})

test('비어 있는 항목이 행마다 다르거나 여러 개면 항목 이름을 쓰지 않는다', () => {
  const notice = getUnsearchableRowNotice(find(['이름', '학번', '전화번호']))

  assert.deepEqual(notice, {
    emphasis: '3행, 5행은 조회 항목이 비어 있어 조회할 수 없어요.',
  })
})

test('알릴 행이 없으면 안내하지 않는다', () => {
  assert.equal(getUnsearchableRowNotice(null), null)
  assert.equal(getUnsearchableRowNotice(find(['이름', '학년'])), null)
})
