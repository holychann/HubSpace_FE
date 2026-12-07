// node --test 로 실행한다. 기대값은 한국어 Excel(Windows 기준)이 셀에 보여 주는 문자열이다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatExcelNumber, KOREAN_BUILTIN_FORMATS } from './excelNumberFormat.js'

const DATE = 46364 // 2026-12-08 (화)
const DATE_TIME = 46364 + 15.5 / 24 // 2026-12-08 15:30
const MORNING = 46364 + (9 * 60 + 5) / (24 * 60) // 2026-12-08 09:05

const format = (fmt, value, options) => formatExcelNumber(fmt, value, options)

test('사용자 지정 숫자 서식의 앞자리 0 을 살린다', () => {
  assert.equal(format('0000000', 12345), '0012345')
  assert.equal(format('000-0000-0000', 1012345678), '010-1234-5678')
})

test('날짜 서식은 일련번호가 아니라 날짜 문자열로 바꾼다', () => {
  assert.equal(format('yyyy"년" m"월" d"일"', DATE), '2026년 12월 8일')
  assert.equal(format('yyyy-mm-dd h:mm', DATE_TIME), '2026-12-08 15:30')
})

test('지역에 따라 달라지는 기본 날짜 서식(14, 22번)은 한국어 Windows 처럼 yyyy-mm-dd 로 쓴다', () => {
  assert.equal(format('m/d/yy', DATE), '2026-12-08')
  assert.equal(format('m/d/yy h:mm', DATE_TIME), '2026-12-08 15:30')
})

test('aaa, aaaa 는 로캘 표시가 없어도 한국어 요일이다', () => {
  assert.equal(format('yyyy-mm-dd (aaa)', DATE), '2026-12-08 (화)')
  assert.equal(format('yyyy"년" mm"월" dd"일" aaaa', DATE), '2026년 12월 08일 화요일')
})

test('한국어 로캘([$-412], [$-ko-KR])이면 요일·월·오전/오후를 한국어로 쓴다', () => {
  assert.equal(format('[$-412]yyyy"년" m"월" d"일" dddd', DATE), '2026년 12월 8일 화요일')
  assert.equal(format('[$-412]ddd', DATE), '화')
  assert.equal(format('[$-ko-KR]dddd', DATE), '화요일')
  assert.equal(format('[$-412]mmm', DATE), '12월')
  assert.equal(format('[$-412]mmmm', DATE), '12월')
  assert.equal(format('[$-412]AM/PM h:mm', DATE_TIME), '오후 3:30')
  assert.equal(format('[$-412]AM/PM h:mm', MORNING), '오전 9:05')
  assert.equal(format('[$-412]A/P h:mm', DATE_TIME), '오후 3:30')
  assert.equal(format('[$-412]yyyy-mm-dd h:mm AM/PM', DATE_TIME), '2026-12-08 3:30 오후')
})

test('로캘 표시가 없으면 Excel 처럼 영어 요일·월·AM/PM 을 쓴다', () => {
  assert.equal(format('yyyy-mm-dd ddd', DATE), '2026-12-08 Tue')
  assert.equal(format('mmm', DATE), 'Dec')
  assert.equal(format('h:mm AM/PM', DATE_TIME), '3:30 PM')
})

test('시스템 자세한 날짜·시간([$-F800], [$-F400])은 한국어 Windows 형식으로 쓴다', () => {
  assert.equal(format('[$-F800]dddd, mmmm dd, yyyy', DATE), '2026년 12월 8일 화요일')
  assert.equal(format('[$-F400]h:mm:ss AM/PM', DATE_TIME), '오후 3:30:00')
})

test('따옴표 안 글자와 \\ 로 이스케이프한 글자는 서식 기호로 보지 않는다', () => {
  assert.equal(format('yyyy"aaa ddd AM/PM"', DATE), '2026aaa ddd AM/PM')
  assert.equal(format('[$-412]yyyy\\a\\a\\a', DATE), '2026aaa')
})

test('통화 기호가 있는 로캘 표시는 기호만 남기고, 기호 없는 로캘 표시는 지운다', () => {
  assert.equal(format('[$₩-412]#,##0', 50000), '₩50,000')
  assert.equal(format('[$-412]General', 123), '123')
})

test('[DBNum] 한자·한글 숫자 서식은 지원하지 않아 아라비아 숫자로 쓴다', () => {
  assert.equal(format('[DBNum4][$-412]General', 123), '123')
})

test('일반 서식의 12자리 이상 정수는 지수 표기 대신 모든 자리를 쓴다', () => {
  assert.equal(format('General', 202412345678), '202412345678')
  assert.equal(format('General', 2024123456), '2024123456')
  assert.equal(format('General', 0.1 + 0.2), '0.3')
  assert.equal(format('General', 1.5e-12), '1.5E-12')
})

test('1904 날짜 체계를 따른다', () => {
  assert.equal(format('yyyy-mm-dd', 0, { date1904: true }), '1904-01-01')
})

test('정의 없이 번호만 저장되는 한국어 기본 서식표는 27~36, 50~58번을 모두 가진다', () => {
  const ids = Object.keys(KOREAN_BUILTIN_FORMATS).map(Number)
  assert.deepEqual(ids, [27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58])
  assert.equal(format(KOREAN_BUILTIN_FORMATS[31], DATE), '2026년 12월 08일')
  assert.equal(format(KOREAN_BUILTIN_FORMATS[32], DATE_TIME), '15시 30분')
})
