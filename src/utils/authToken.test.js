// node --test 로 실행한다. 브라우저 전역 없이 JWT payload 를 읽는 함수만 검사한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getTokenExpiresAt, getTokenSubject, isOtherAccountToken } from './authToken.js'

const EXP_SECONDS = 1_800_000_000

// 서버처럼 UTF-8 바이트를 base64url(+ → -, / → _, 패딩 없음)로 쓴다. eslint 전역이 globals.browser 뿐이라 Buffer 대신 btoa 를 쓴다.
const encodePayload = (payload) => {
  const binary = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload)))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const makeToken = (payload) => `header.${encodePayload(payload)}.signature`

test('JWT payload 의 sub 를 읽는다', () => {
  assert.equal(getTokenSubject(makeToken({ sub: 'google_1029384756', exp: EXP_SECONDS })), 'google_1029384756')
})

test('base64url 문자(-, _)가 있고 패딩이 없는 payload 도 읽는다', () => {
  const token = makeToken({ sub: 'user?>~@hub.kr', exp: EXP_SECONDS })
  const payload = token.split('.')[1]
  // 표준 base64 였다면 + 나 / 가 들어갔을 payload 이고, 패딩을 뗐다.
  assert.match(payload, /[-_]/)
  assert.equal(payload.length % 4 === 0, false)

  assert.equal(getTokenSubject(token), 'user?>~@hub.kr')
  assert.equal(getTokenExpiresAt(token), EXP_SECONDS * 1000)
})

test('UTF-8 여러 바이트 문자로 된 sub 도 깨지지 않게 읽는다', () => {
  assert.equal(getTokenSubject(makeToken({ sub: '관리자@허브스페이스', exp: EXP_SECONDS })), '관리자@허브스페이스')
  assert.equal(getTokenSubject(makeToken({ sub: '운영진🙂', exp: EXP_SECONDS })), '운영진🙂')
  assert.equal(getTokenExpiresAt(makeToken({ sub: '운영진🙂', exp: EXP_SECONDS })), EXP_SECONDS * 1000)
})

test('sub 가 없거나 문자열이 아니거나 비어 있으면 null 이다', () => {
  assert.equal(getTokenSubject(makeToken({ exp: EXP_SECONDS })), null)
  assert.equal(getTokenSubject(makeToken({ sub: 1234, exp: EXP_SECONDS })), null)
  assert.equal(getTokenSubject(makeToken({ sub: { id: 'a' }, exp: EXP_SECONDS })), null)
  assert.equal(getTokenSubject(makeToken({ sub: '', exp: EXP_SECONDS })), null)
})

test('읽을 수 없는 토큰이면 sub 는 null 이다', () => {
  assert.equal(getTokenSubject(null), null)
  assert.equal(getTokenSubject(undefined), null)
  assert.equal(getTokenSubject(''), null)
  assert.equal(getTokenSubject('broken'), null)
  assert.equal(getTokenSubject('header.!!!.signature'), null)
  assert.equal(getTokenSubject(`header.${btoa('not json')}.signature`), null)
  assert.equal(getTokenSubject(`header.${btoa('null')}.signature`), null)
})

test('UTF-8 로 풀 수 없는 payload 는 대체 문자로 고쳐 읽지 않고 읽기 실패로 본다', () => {
  // "sub" 값에 UTF-8 이 아닌 바이트(0xFF 0xFE)가 들어 있다. 그대로 고쳐 읽으면 '\uFFFD\uFFFD' 라는 다른 계정 이름이 된다.
  const binary = `{"sub":"\xff\xfe","exp":${EXP_SECONDS}}`
  const token = `header.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.signature`

  assert.equal(getTokenSubject(token), null)
  assert.equal(getTokenExpiresAt(token), 0)
})

test('원래 토큰에 sub 가 있을 때만 다른 계정의 토큰인지 비교한다', () => {
  const accountA = makeToken({ sub: 'a@hub.kr', exp: EXP_SECONDS })
  const renewedA = makeToken({ sub: 'a@hub.kr', exp: EXP_SECONDS + 3600 })
  const accountB = makeToken({ sub: 'b@hub.kr', exp: EXP_SECONDS })
  const withoutSubject = makeToken({ exp: EXP_SECONDS })

  assert.equal(isOtherAccountToken(accountA, renewedA), false)
  assert.equal(isOtherAccountToken(accountA, accountB), true)
  // 계정을 확인할 수 없는 토큰은 원래 계정의 토큰으로 보지 않는다.
  assert.equal(isOtherAccountToken(accountA, withoutSubject), true)
  assert.equal(isOtherAccountToken(accountA, null), true)
  // 원래 토큰에서 계정을 읽지 못하면(예전 토큰, 토큰 없이 시작한 복구) 비교하지 않는다.
  assert.equal(isOtherAccountToken(withoutSubject, accountB), false)
  assert.equal(isOtherAccountToken(null, accountB), false)
})
