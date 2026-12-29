import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toEventList } from './eventList.js'

const NOW = Date.parse('2026-12-29T14:20:00+09:00')
const form = { id: '1', eventTitle: '겨울 세미나 신청', eventType: 'FORM' }
const sheet = {
  id: '2',
  eventTitle: '학생회비 납부 여부 조회',
  eventType: 'FILE',
  sheetSpreadsheetId: 'sheet-a',
  sheetSyncedAt: '2026-12-29T14:19:54',
}

test('목록과 개수를 꺼내고, 감싸지 않은 답과 개수가 없는 답도 읽는다', () => {
  const events = [{ ...form, sheetSyncCooldownUntil: null }]
  assert.deepEqual(toEventList({ data: { events: [form], count: 7 } }, NOW), { events, count: 7 })
  assert.deepEqual(toEventList({ events: [form] }, NOW), { events, count: 1 })
  for (const res of [undefined, null, {}, { data: {} }, { events: null }]) {
    assert.deepEqual(toEventList(res, NOW), { events: [], count: 0 })
  }
})

test('반영이 잠긴 남은 초는 답을 받은 때를 기준으로 끝나는 때로 바꾸고 초는 남기지 않는다', () => {
  const [event] = toEventList(
    { events: [{ ...sheet, sheetSyncRetryAfterSeconds: 24 }] },
    NOW,
  ).events
  assert.deepEqual(event, { ...sheet, sheetSyncCooldownUntil: NOW + 24_000 })
})

test('잠기지 않았거나 남은 초를 주지 않는 이전 서버면 null 이다', () => {
  const { events } = toEventList(
    { events: [{ ...sheet, sheetSyncRetryAfterSeconds: null }, sheet, form] },
    NOW,
  )
  assert.deepEqual(
    events.map((event) => event.sheetSyncCooldownUntil),
    [null, null, null],
  )
})
