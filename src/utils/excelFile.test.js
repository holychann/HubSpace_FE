// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isExcelFileName,
  isUploadFileName,
  isUploadSize,
  MAX_UPLOAD_BYTES,
  sheetNotice,
} from './excelFile.js'

test('엑셀 파일 이름은 .xlsx, .xls 로 끝난다 (대소문자 무시)', () => {
  assert.equal(isExcelFileName('명단.xlsx'), true)
  assert.equal(isExcelFileName('명단.XLS'), true)
  assert.equal(isExcelFileName('명단.csv'), false)
  assert.equal(isExcelFileName('명단.xlsx.csv'), false)
  assert.equal(isExcelFileName('명단.xlsm'), false)
})

test('올릴 수 있는 파일은 엑셀뿐이고 CSV, TSV 는 막는다', () => {
  for (const name of ['a.xlsx', 'a.XLS']) assert.equal(isUploadFileName(name), true)
  for (const name of ['a.csv', 'a.TSV', 'a.txt', 'a.numbers', 'xlsx']) assert.equal(isUploadFileName(name), false)
})

test('올릴 수 있는 크기는 24MB 까지고, 1바이트라도 넘으면 막는다', () => {
  assert.equal(MAX_UPLOAD_BYTES, 24 * 1024 * 1024)
  assert.equal(isUploadSize(MAX_UPLOAD_BYTES - 1), true)
  assert.equal(isUploadSize(MAX_UPLOAD_BYTES), true)
  assert.equal(isUploadSize(MAX_UPLOAD_BYTES + 1), false)
})

test('가장 큰 파일에 가장 긴 항목 이름을 더해도 서버의 요청 상한(25MB)을 넘지 않는다', () => {
  const SERVER_LIMIT_BYTES = 25 * 1024 * 1024
  // 엑셀 셀의 최대 글자 수. 조회 항목 3개와 표시 항목 3개를 모두 이 길이의 한글로 채운다.
  const column = '가'.repeat(32767)
  const request = JSON.stringify({
    eventTitle: '가'.repeat(255),
    count: 30000,
    searchColumns: [column, column, column],
    displayColumns: [column, column, column],
    eventType: 'FILE',
  })
  // multipart 의 경계와 헤더. 파일 이름이 들어가도 1KB 를 넘지 않지만 넉넉히 잡는다.
  const multipartBytes = 10 * 1024
  const requestBytes = new TextEncoder().encode(request).length
  assert.ok(MAX_UPLOAD_BYTES + requestBytes + multipartBytes < SERVER_LIMIT_BYTES)
})

test('데이터가 있는 시트가 둘 이상일 때만 어느 시트를 읽었는지 알린다', () => {
  assert.equal(sheetNotice({ sheetName: '명단', dataSheetNames: ['명단'] }), null)
  assert.equal(
    sheetNotice({ sheetName: '명단', dataSheetNames: ['명단', '메모', '환불'] }),
    "시트 3개 중 첫 번째 시트 '명단'만 읽었어요",
  )
})
