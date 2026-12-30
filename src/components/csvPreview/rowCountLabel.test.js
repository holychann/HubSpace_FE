// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getRowCountLabels } from './rowCountLabel.js'

test('저장할 행 수를 모르거나 행 수와 같으면 행 수만 적는다', () => {
  assert.deepEqual(getRowCountLabels(83, null), ['83개 행'])
  assert.deepEqual(getRowCountLabels(83, 83), ['83개 행'])
  assert.deepEqual(getRowCountLabels(0, null), ['0개 행'])
})

test('저장할 행이 모자라면 한 항목에 함께 적는다', () => {
  assert.deepEqual(getRowCountLabels(83, 75), ['83개 행 중 75개 저장'])
  assert.deepEqual(getRowCountLabels(83, 0), ['83개 행 중 0개 저장'])
})

test('저장할 행이 더 많아도 행 수는 그대로 두고 저장할 행 수를 따로 적는다', () => {
  // 체크박스 항목만으로 조회하면 서버는 명단으로 세지 않은 행(FALSE 뿐인 행)까지 저장한다.
  assert.deepEqual(getRowCountLabels(2, 999), ['2개 행', '999개 저장'])
  assert.deepEqual(getRowCountLabels(0, 3), ['0개 행', '3개 저장'])
})
