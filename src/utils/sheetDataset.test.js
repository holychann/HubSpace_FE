// node --test 로 실행한다. 시트에서 읽은 행이 엑셀로 올린 명단과 같은 모양의 데이터가 되는지 본다.
// 행은 서버가 주는 모양으로 쓴다: 빈 행은 [] 이고 나머지 행은 폭이 모두 같다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_DATA_ROWS } from './csvDatasetParser.js'
import { SHEET_READ_ERROR_COPY } from './sheetCopy.js'
import { getSheetUrl, toSheetDataset } from './sheetDataset.js'

const TAB = '1차 납부'

test('엑셀과 같은 모양의 데이터를 만든다', () => {
  const { dataset, error } = toSheetDataset(
    [
      ['이름', '학번'],
      ['김하나', '0123456'],
    ],
    TAB,
  )

  assert.equal(error, undefined)
  assert.deepEqual(dataset, {
    headers: ['이름', '학번'],
    rowCount: 1,
    previewRows: [['김하나', '0123456']],
    rows: [{ rowNumber: 2, cells: ['김하나', '0123456'] }],
  })
})

test('가운데 빈 행 뒤의 행 번호는 시트와 같다', () => {
  const { dataset } = toSheetDataset(
    [['이름', '학번'], ['김하나', '0123456'], [], ['이둘', '0123457']],
    TAB,
  )

  assert.equal(dataset.rowCount, 2)
  assert.deepEqual(dataset.rows[1], { rowNumber: 4, cells: ['이둘', '0123457'] })
})

test('쉼표와 따옴표, 줄바꿈이 든 칸도 값과 행 번호를 지킨다', () => {
  const { dataset } = toSheetDataset(
    [
      ['이름', '비고'],
      ['김하나', '"환불", 12월\n계좌 확인'],
      ['이둘', ''],
    ],
    TAB,
  )

  assert.deepEqual(dataset.rows, [
    { rowNumber: 2, cells: ['김하나', '"환불", 12월\n계좌 확인'] },
    { rowNumber: 3, cells: ['이둘', ''] },
  ])
})

test('탭 이름이 .tsv 로 끝나도 같은 데이터를 만든다', () => {
  const rows = [
    ['이름', '학번'],
    ['김하나', '0123456'],
  ]

  assert.deepEqual(toSheetDataset(rows, '명단.tsv'), toSheetDataset(rows, TAB))
})

test('내용이 없으면 2-12 문구', () => {
  assert.deepEqual(toSheetDataset([], TAB), { error: SHEET_READ_ERROR_COPY.emptyTab(TAB) })
})

test('1행이 비어 있으면 서버와 같은 문구', () => {
  const rows = [[], ['이름', '학번'], ['김하나', '0123456']]

  assert.deepEqual(toSheetDataset(rows, TAB), { error: SHEET_READ_ERROR_COPY.emptyFirstRow })
})

test('1행이 표 제목이면 2-09 문구', () => {
  const rows = [['2026-2 학생회비 납부 명단', '', ''], [], ['이름', '학번', '금액']]

  assert.deepEqual(toSheetDataset(rows, TAB), { error: SHEET_READ_ERROR_COPY.titleRow })
})

test('항목 이름이 빈 열은 2-10 문구', () => {
  const rows = [
    ['이름', '학번', '', '금액'],
    ['김하나', '0123456', '', '30,000원'],
  ]

  assert.deepEqual(toSheetDataset(rows, TAB), { error: SHEET_READ_ERROR_COPY.emptyHeader(3) })
})

test('30000행을 넘으면 2-11 문구', () => {
  const getRows = (count) => [
    ['이름', '학번'],
    ...Array.from({ length: count }, (_, i) => ['김하나', String(i)]),
  ]

  assert.equal(toSheetDataset(getRows(MAX_DATA_ROWS), TAB).dataset.rowCount, 30000)
  assert.deepEqual(toSheetDataset(getRows(MAX_DATA_ROWS + 1), TAB), {
    error: SHEET_READ_ERROR_COPY.tooManyRows,
  })
})

test('시트의 주소는 고른 탭을 가리킨다', () => {
  assert.equal(getSheetUrl('abc', 7), 'https://docs.google.com/spreadsheets/d/abc/edit#gid=7')
})
