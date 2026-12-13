import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDate, makeSearchUrl, toSafeHttpUrl } from './formatStrings.js'

test('생성일은 YYYY.MM.DD 형식으로 포맷한다', () => {
  assert.equal(formatDate('2026-07-04T09:00:00.000Z'), '2026.07.04')
  assert.equal(formatDate(''), '')
  assert.equal(formatDate(null), '')
})

test('조회용 링크는 이벤트 ID 를 인코딩해 만든다', () => {
  assert.equal(makeSearchUrl('12345'), 'https://hubspacekw.com/search?eventId=12345')
  assert.equal(makeSearchUrl('event with space'), 'https://hubspacekw.com/search?eventId=event%20with%20space')
  assert.equal(makeSearchUrl(''), '')
  assert.equal(makeSearchUrl(null), '')
})

test('http/https 링크만 새 탭 열기 주소로 허용한다', () => {
  assert.equal(
    toSafeHttpUrl('https://hubspacekw.com/search?eventId=12345'),
    'https://hubspacekw.com/search?eventId=12345',
  )
  assert.equal(
    toSafeHttpUrl('  https://docs.google.com/forms/d/abc123/edit  '),
    'https://docs.google.com/forms/d/abc123/edit',
  )
  assert.equal(
    toSafeHttpUrl('http://localhost:5173/search?eventId=preview-form-001'),
    'http://localhost:5173/search?eventId=preview-form-001',
  )
})

test('안전하지 않거나 잘못된 주소는 새 탭 링크로 쓰지 않는다', () => {
  for (const invalid of [
    '',
    '   ',
    null,
    undefined,
    123,
    '/search?eventId=1',
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'mailto:test@example.com',
    'not-a-url',
  ]) {
    assert.equal(toSafeHttpUrl(invalid), null)
  }
})
