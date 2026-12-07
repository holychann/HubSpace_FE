// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isExcelFileName, isUploadFileName, sheetNotice } from './excelFile.js'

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

test('데이터가 있는 시트가 둘 이상일 때만 어느 시트를 읽었는지 알린다', () => {
  assert.equal(sheetNotice({ sheetName: '명단', dataSheetNames: ['명단'] }), null)
  assert.equal(
    sheetNotice({ sheetName: '명단', dataSheetNames: ['명단', '메모', '환불'] }),
    "시트 3개 중 첫 번째 시트 '명단'만 읽었어요",
  )
})
