// node --test 로 실행한다. 엑셀 파일을 CSV 로 바꾼 결과가 엑셀 화면의 값·행 번호와 같고, 엄격한 CSV 파서를 통과하는지 본다.
// excelFixtures 의 파일은 한국어 Excel(Mac 16.85)로 만들었다. 작성자 정보는 지웠다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as XLSX from 'xlsx'
import { rowsToCsv } from './csvRows.js'
import { excelToCsv, readFirstSheet } from './excelToCsv.js'
import { parseCsvDataset } from './csvDatasetParser.js'

const fixture = (name) => new Uint8Array(readFileSync(new URL(`./excelFixtures/${name}`, import.meta.url)))

// sheets: { 시트이름: 2차원 배열 }. 값 자리에 { t, v, z } 셀 객체를 넣으면 서식이 걸린 셀이 된다.
const makeWorkbook = (sheets, { hidden = [], origin, bookType = 'xlsx' } = {}) => {
  const workbook = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows, { origin }), name)
  }
  workbook.Workbook = { Sheets: Object.keys(sheets).map((name) => ({ Hidden: hidden.includes(name) ? 1 : 0 })) }
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType }))
}

const parseCsv = (csv) => parseCsvDataset(new TextEncoder().encode(csv), '명단.xlsx')

const DATE = 46364 // 2026-12-08

test('텍스트 셀과 사용자 지정 서식(0000000)이 걸린 숫자 셀의 학번 앞자리 0 을 지킨다', () => {
  const data = makeWorkbook({
    명단: [
      ['이름', '학번(텍스트)', '학번(서식)'],
      ['홍길동', '0012345', { t: 'n', v: 12345, z: '0000000' }],
    ],
  })

  const { csv } = excelToCsv(data)

  assert.equal(csv, '이름,학번(텍스트),학번(서식)\r\n홍길동,0012345,0012345\r\n')
  assert.deepEqual(parseCsv(csv).previewRows[0], ['홍길동', '0012345', '0012345'])
})

test('날짜 셀은 일련번호가 아니라 화면에 보이는 날짜로 바꾼다', () => {
  const data = makeWorkbook({
    명단: [
      ['입력한 날짜', '년월일', '시각'],
      [
        { t: 'n', v: DATE, z: 'm/d/yy' },
        { t: 'n', v: DATE, z: 'yyyy"년" m"월" d"일"' },
        { t: 'n', v: DATE + 15.5 / 24, z: 'h:mm' },
      ],
    ],
  })

  const { rows } = readFirstSheet(data)

  assert.deepEqual(rows[1], ['2026-12-08', '2026년 12월 8일', '15:30'])
})

test('쉼표·따옴표·줄바꿈이 든 셀을 따옴표로 감싸 엄격한 파서를 통과한다', () => {
  const values = ['홍,길동', '그는 "안녕" 이라 했다', '첫 줄\n둘째 줄', '"맨 앞 따옴표']
  const data = makeWorkbook({ 명단: [['가', '나', '다', '라'], values] })

  const { csv } = excelToCsv(data)

  assert.equal(
    csv.split('\r\n')[1],
    '"홍,길동","그는 ""안녕"" 이라 했다","첫 줄\n둘째 줄","""맨 앞 따옴표"',
  )
  const parsed = parseCsv(csv)
  assert.equal(parsed.rowCount, 1)
  assert.deepEqual(parsed.previewRows[0], values)
})

test('중간의 빈 행도 빈 줄로 남겨 CSV 의 N번째 줄이 엑셀의 N행이 된다', () => {
  const data = makeWorkbook({
    명단: [['이름', '학번'], ['홍길동', '1'], [], [null, null], ['김철수', '4']],
  })

  const { csv } = excelToCsv(data)
  const lines = csv.split('\r\n')

  assert.equal(lines[2], '') // 엑셀 3행
  assert.equal(lines[3], '') // 엑셀 4행
  assert.equal(lines[4], '김철수,4') // 엑셀 5행
  const parsed = parseCsv(csv)
  assert.equal(parsed.rowCount, 2)
  assert.deepEqual(parsed.previewRows, [['홍길동', '1'], ['김철수', '4']])
})

test('데이터가 1행보다 아래에서 시작해도 앞쪽 빈 행을 지우지 않는다', () => {
  const data = makeWorkbook({ 명단: [['이름', '학번'], ['홍길동', '1']] }, { origin: 'A3' })

  const { rows } = readFirstSheet(data)

  assert.deepEqual(rows, [[], [], ['이름', '학번'], ['홍길동', '1']])
  // 줄 번호가 그대로라서 파서도 엑셀과 같은 1행을 문제로 짚는다.
  assert.throws(() => parseCsv(rowsToCsv(rows)), {
    message: '파일이 비어 있거나 1행(헤더)이 비어 있습니다.',
  })
})

test('1행이 비어 있으면 생성 화면의 너그러운 파서가 다른 행을 헤더로 읽지 않게 변환에서 거부한다', () => {
  const data = makeWorkbook({ 명단: [['이름', '학번'], ['홍길동', '1']] }, { origin: 'A3' })

  assert.throws(() => excelToCsv(data), {
    message: "1행(헤더)이 비어 있습니다. 첫 번째 시트('명단')의 1행에 항목 이름을 적어 주세요.",
  })
})

test('1행이 표 제목이면 열 번호 대신 제목 줄을 지우라고 알린다', () => {
  const message = '1행의 표 제목을 지워 주세요.'
  const roster = [['이름', '학번', '전화번호', '결과'], ['홍길동', '1', '010-1111-2222', '합격']]

  assert.throws(() => excelToCsv(makeWorkbook({ 명단: [['2026 MT 명단'], ...roster] })), { message })
  assert.throws(() => excelToCsv(makeWorkbook({ 명단: [['2026 MT 명단'], [], ...roster] })), { message })
  assert.throws(() => excelToCsv(makeWorkbook({ 명단: [[null, null, null, '12월 24일 기준'], ...roster] })), {
    message,
  })
})

test('항목 이름이 일부만 빠진 1행은 제목으로 보지 않는다', () => {
  const oneMissing = makeWorkbook({ 명단: [['이름', '학번', null, '결과'], ['홍길동', '1', '메모', '합격']] })
  // 오른쪽에 떨어진 메모 때문에 열이 많아져도, 아래에 1행보다 채워진 줄이 없으면 제목이 아니다.
  const farNote = makeWorkbook({
    명단: [['이름', '학번', null, null, null, null, '메모'], ['홍길동', '1'], ['김철수', '2']],
  })

  for (const data of [oneMissing, farNote]) {
    assert.throws(() => parseCsv(excelToCsv(data).csv), {
      message: '1행(헤더): 3번째 열의 이름이 비어 있습니다.',
    })
  }
})

test('열 번호도 엑셀과 같아서 헤더 없는 열을 엑셀의 열 순서로 짚는다', () => {
  const data = makeWorkbook({ 명단: [['이름', '학번'], ['홍길동', '1', '메모']] })

  assert.throws(() => parseCsv(excelToCsv(data).csv), {
    message: '1행(헤더): 3번째 열의 이름이 비어 있습니다.',
  })
})

test('오른쪽·아래 끝의 빈 셀(공백뿐인 셀 포함)은 CSV 에 넣지 않는다', () => {
  const data = makeWorkbook({ 명단: [['이름', '학번', ' '], ['홍길동', '1', ''], [' ', null, '  ']] })

  const { csv } = excelToCsv(data)

  assert.equal(csv, '이름,학번\r\n홍길동,1\r\n')
})

test('SheetJS 가 해석하지 못하는 서식이 걸린 셀이 있어도 파일 전체를 거부하지 않고 값을 쓴다', () => {
  const data = makeWorkbook({ 명단: [['이름', '점수'], ['홍길동', { t: 'n', v: 95, z: 'Q0' }]] })

  const { rows } = readFirstSheet(data)

  assert.deepEqual(rows[1], ['홍길동', '95'])
})

test('시트가 여러 개면 첫 번째 시트만 읽고, 데이터가 있는 시트 이름을 함께 돌려준다', () => {
  const data = makeWorkbook({
    명단: [['이름', '학번'], ['홍길동', '1']],
    메모: [['메모'], ['환불 확인']],
    빈시트: [],
  })

  const result = excelToCsv(data)

  assert.equal(result.sheetName, '명단')
  assert.deepEqual(result.dataSheetNames, ['명단', '메모'])
  assert.equal(result.csv, '이름,학번\r\n홍길동,1\r\n')
})

test('숨긴 시트는 건너뛰고 화면에 보이는 첫 번째 시트를 읽는다', () => {
  const data = makeWorkbook(
    { 숨김: [['계산용'], ['1']], 명단: [['이름', '학번'], ['홍길동', '1']] },
    { hidden: ['숨김'] },
  )

  const result = excelToCsv(data)

  assert.equal(result.sheetName, '명단')
  assert.deepEqual(result.dataSheetNames, ['명단'])
})

test('첫 번째 시트가 비어 있으면 시트 이름과 함께 거부한다', () => {
  const withOther = makeWorkbook({ Sheet1: [], 명단: [['이름'], ['홍길동']] })
  const allEmpty = makeWorkbook({ Sheet1: [] })

  assert.throws(() => excelToCsv(withOther), {
    message:
      "첫 번째 시트('Sheet1')에 내용이 없습니다. 명단이 있는 시트를 맨 앞으로 옮긴 뒤 다시 올려 주세요.",
  })
  assert.throws(() => excelToCsv(allEmpty), { message: "첫 번째 시트('Sheet1')에 내용이 없습니다." })
})

test('한국어 Excel 로 만든 명단 파일을 엑셀 화면 값으로 바꾸고 엄격한 파서를 통과한다', () => {
  const result = excelToCsv(fixture('roster.xlsx'))

  assert.equal(result.sheetName, '명단')
  assert.deepEqual(result.dataSheetNames, ['명단', '메모'])
  // 생년월일(입력한 날짜, 14번)은 한국어 Windows 표시로 쓴다. Mac Excel 화면은 2005.3.7 이다.
  // 납부일은 Mac Excel 에서 yyyy"년" m"월" d"일" 을 골랐는데 정의 없는 31번으로 저장됐다.
  // 31번은 한국어 Windows 표시(2026년 12월 08일)로 쓴다. Mac Excel 화면은 2026년 12월 8일 이다.
  assert.deepEqual(readFirstSheet(fixture('roster.xlsx')).rows, [
    ['이름', '학번', '생년월일', '연락처', '납부액', '납부일', '비고'],
    ['김민준', '2412345', '2005-03-07', '010-1234-5678', '50,000', '2026년 12월 08일', '1차 납부'],
    ['이서연', '2400001', '2006-11-30', '010-2222-3333', '30,000', '2026년 12월 04일', '쉼표, 포함'],
    [],
    ['박지호', '0012345', '2005-01-15', '010-4444-5555', '0', '2026년 11월 24일', '따옴표 "확인"'],
    ['최수아', '2412346', '2004-12-25', '010-6666-7777', '50,000', '2026년 12월 08일', '줄바꿈\n두 번째 줄'],
  ])
  const parsed = parseCsv(result.csv)
  assert.equal(parsed.rowCount, 4)
  assert.deepEqual(parsed.headers, ['이름', '학번', '생년월일', '연락처', '납부액', '납부일', '비고'])
})

// korean-formats 의 B열. 값은 한국어 Excel 화면과 같고, 다른 곳은 주석에 Mac Excel 화면을 적었다.
const KOREAN_FORMAT_VALUES = {
  2: '2026-12-08',
  3: '2026년 12월 08일', // 정의 없는 31번. Mac Excel: 2026년 12월 8일
  4: '2026년 12월 08일',
  5: '2026년 12월 8일 화요일', // [$-F800] 시스템 자세한 날짜
  6: '12월 08일',
  7: '26-12-08',
  8: '12/8',
  9: '2026년 12월 8일 화요일',
  10: '2026-12-08 (화)',
  11: '2026년 12월 08일 화요일',
  12: '2026-12-08 Tue',
  13: '2026-12-08 15:30',
  14: '오후 3:30',
  15: '15시 30분', // 정의 없는 32번
  16: '오후 3:30:00', // [$-F400] Mac Excel: 오후 3시 30분 0초
  17: '15:30',
  18: '0012345',
  19: '2024123456',
  20: '202412345678', // 일반 서식 12자리. Excel: 2.02412E+11
  22: '0.3',
  23: '1,234,567',
  24: '₩50,000',
  25: ' ₩50,000 ', // 회계 서식. Excel 은 열 너비만큼 ₩ 와 숫자 사이를 공백으로 채운다
  27: '25%',
  28: '3.14',
  29: '010-1234-5678',
  30: '(021) 234-5678',
  31: '900101-1234567',
  32: '123', // [DBNum4] 한글 숫자. Excel: 일백이십삼
  33: '00123',
  34: '2026-12-08', // 입력한 2026-12-08 (14번). Mac Excel: 2026.12.8
  35: '12월 8일',
  36: '2026.12.8',
  37: '15:30',
  38: '00123',
  39: '010-1234-5678',
  40: '1,234',
  41: '25%',
  42: '2026-12-08', // =DATE(2026,12,8) (14번)
  43: 'TRUE',
  44: '#DIV/0!',
  45: 'A, "B"\nC',
}

test('한국어 Excel 서식 시험 파일(.xlsx)의 표시 값을 맞춘다', () => {
  const { rows } = readFirstSheet(fixture('korean-formats.xlsx'))

  for (const [row, expected] of Object.entries(KOREAN_FORMAT_VALUES)) {
    assert.equal(rows[row - 1][1], expected, `${row}행 ${rows[row - 1][0]}`)
  }
})

test('정의 없이 번호만 저장된 한국어 기본 서식(27~36, 50~58번)을 한국어 표시로 바꾼다', () => {
  const { rows } = readFirstSheet(fixture('korean-builtin-ids.xlsx'))
  const byId = Object.fromEntries(rows.map(([id, value]) => [id, value]))

  assert.deepEqual(byId, {
    14: '2026-12-08',
    22: '2026-12-08 15:30',
    27: '2026年 12月 08日',
    28: '12-08',
    29: '12-08',
    30: '12-08-26',
    31: '2026년 12월 08일',
    32: '15시 30분',
    33: '15시 30분 00초',
    34: '2026-12-08',
    35: '2026-12-08',
    36: '2026年 12月 08日',
    50: '2026年 12月 08日',
    51: '12-08',
    52: '2026-12-08',
    53: '2026-12-08',
    54: '12-08',
    55: '2026-12-08',
    56: '2026-12-08',
    57: '2026年 12月 08日',
    58: '12-08',
  })
})

test('옛 형식(.xls)도 읽는다', () => {
  const { rows } = readFirstSheet(fixture('korean-formats.xls'))
  const value = (row) => rows[row - 1][1]

  assert.equal(value(2), '2026-12-08')
  assert.equal(value(10), '2026-12-08 (화)')
  assert.equal(value(14), '오후 3:30')
  assert.equal(value(18), '0012345')
  assert.equal(value(33), '00123')
  assert.equal(value(34), '2026-12-08')
  // 정의 없이 번호만 저장된 한국어 기본 서식(31, 32번)
  assert.equal(value(3), '2026년 12월 08일')
  assert.equal(value(15), '15시 30분')
})

test('.xls 결과는 앞서 읽은 파일에 따라 달라지지 않는다', () => {
  const first = readFirstSheet(fixture('korean-formats.xls')).rows
  readFirstSheet(makeWorkbook({ 서식: [['값'], [{ t: 'n', v: DATE, z: 'm/d/yy' }]] }, { bookType: 'xls' }))
  readFirstSheet(fixture('korean-formats.xlsx'))

  assert.deepEqual(readFirstSheet(fixture('korean-formats.xls')).rows, first)
})

test('암호가 걸린 파일은 이유를 알려 주며 거부한다', () => {
  const message = '암호가 걸린 엑셀 파일은 읽을 수 없습니다. 엑셀에서 암호를 해제한 뒤 다시 올려 주세요.'

  assert.throws(() => excelToCsv(fixture('password.xlsx')), { message })
  assert.throws(() => excelToCsv(fixture('password.xls')), { message })
})

test('손상된 파일과 엑셀이 아닌 파일은 이유를 알려 주며 거부한다', () => {
  const broken = fixture('roster.xlsx').slice(0, 3000)
  const random = Uint8Array.from({ length: 4000 }, (_, i) => (i * 7919 + 13) % 256)
  const csvText = new TextEncoder().encode('이름,학번\n홍길동,1\n')

  assert.throws(() => excelToCsv(broken), {
    message: '엑셀 파일을 읽을 수 없습니다. 파일이 손상되었을 수 있으니 엑셀에서 열어 다시 저장해 주세요.',
  })
  for (const data of [random, csvText]) {
    assert.throws(() => excelToCsv(data), {
      message: '엑셀 파일 형식이 아닙니다. 엑셀에서 열어 Excel 통합 문서(.xlsx)로 다시 저장해 주세요.',
    })
  }
  assert.throws(() => excelToCsv(new Uint8Array(0)), { message: '파일이 비어 있습니다.' })
})
