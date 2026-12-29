import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isCreatedCard } from './createdCard.js'

const FORM_URL = 'https://docs.google.com/forms/d/e/abc/viewform'
const formEvent = { id: '812345678901234567', eventType: 'FORM', formUrl: FORM_URL }
const sheetEvent = { id: '812345678901234567', eventType: 'FILE', sheetSpreadsheetId: 'sheet' }

test('방금 만든 것이 없으면 어느 카드도 아니다', () => {
  assert.equal(isCreatedCard(formEvent, null), false)
  assert.equal(isCreatedCard(sheetEvent, null), false)
  assert.equal(isCreatedCard(sheetEvent, {}), false)
})

test('폼은 폼 주소로 찾는다', () => {
  const created = { formUrl: FORM_URL, searchColumns: ['이름', '학번'] }
  assert.equal(isCreatedCard(formEvent, created), true)
  assert.equal(isCreatedCard({ ...formEvent, formUrl: `${FORM_URL}2` }, created), false)
  assert.equal(isCreatedCard(sheetEvent, created), false)
})

// 응답의 eventId 는 큰 숫자라 JSON 으로 읽을 때 끝자리가 바뀐다. 목록의 id 는 문자열이라 정확하다.
test('시트는 끝자리가 바뀐 응답의 eventId 로도 찾는다', () => {
  const { eventId } = JSON.parse('{ "eventId": 812345678901234567 }')
  assert.notEqual(String(eventId), sheetEvent.id)
  assert.equal(isCreatedCard(sheetEvent, { eventId }), true)
})

test('같은 시트로 먼저 만든 다른 페이지는 방금 만든 카드가 아니다', () => {
  const { eventId } = JSON.parse('{ "eventId": 812345678901234567 }')
  // TSID 는 아래 22비트 위가 만든 시각(1/1000초)이다. 1/1000초만 달라도 다른 숫자로 읽힌다.
  const earlierId = String(812345678901234567n - (1n << 22n))
  assert.equal(isCreatedCard({ ...sheetEvent, id: earlierId }, { eventId }), false)
})
