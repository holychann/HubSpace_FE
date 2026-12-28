import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatShortTime } from './serverTime.js'

test('서버_시각을_적힌_숫자대로_연도와_초를_빼고_적는다', () => {
  for (const value of [
    '2026-12-24T18:05:12',
    '2026-12-24T18:05:12.5',
    '2026-12-24T18:05:12.123456',
  ]) {
    assert.equal(formatShortTime(value), '12.24 18:05')
  }
})

test('읽을_수_없는_시각이면_null_이다', () => {
  for (const value of [undefined, null, '', '2026-12-24', '12.24 18:05']) {
    assert.equal(formatShortTime(value), null)
  }
})
