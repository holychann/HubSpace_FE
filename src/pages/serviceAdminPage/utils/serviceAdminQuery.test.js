import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getPageParam, isIdParam, withQuery } from './serviceAdminQuery.js'

test('값이 없는 항목은 주소에 붙이지 않는다', () => {
  assert.equal(
    withQuery('/v1/admin/members', { status: undefined, q: '', page: null }),
    '/v1/admin/members',
  )
  assert.equal(withQuery('/v1/admin/members', { status: 'LOCKED', q: '' }), '/v1/admin/members?status=LOCKED')
})

test('첫 페이지 번호 0 은 빈 값이 아니므로 붙인다', () => {
  assert.equal(withQuery('/v1/admin/logs', { page: 0 }), '/v1/admin/logs?page=0')
})

test('한글과 특수 문자가 든 검색어를 그대로 되읽을 수 있다', () => {
  for (const q of ['김민서', '100%', 'a&b=c', '_\\', '학생회 1+1', 'kim@example.com', '😀']) {
    const url = new URL(withQuery('/v1/admin/members', { q, page: 2 }), 'http://hubspace.local')
    assert.equal(url.pathname, '/v1/admin/members')
    assert.equal(url.searchParams.get('q'), q)
    assert.equal(url.searchParams.get('page'), '2')
  }
})

test('화면 주소의 페이지는 1부터 세고, 숫자가 아니거나 너무 크면 첫 페이지로 본다', () => {
  assert.equal(getPageParam('1'), 1)
  assert.equal(getPageParam('12'), 12)
  for (const value of [null, '', '0', '-1', '1.5', 'abc', '99999999999']) {
    assert.equal(getPageParam(value), 1)
  }
})

test('상세 주소의 ID 는 숫자 1~19자리만 받는다', () => {
  for (const id of ['1', '812345678901234567', '9223372036854775807']) assert.equal(isIdParam(id), true)
  for (const id of [undefined, '', 'abc', '12a', '-1', '1.5', ' 12', '12\n', '12345678901234567890']) {
    assert.equal(isIdParam(id), false)
  }
})
