import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isReasonValid,
  isWithdrawEmailMatched,
  REASON_MAX_LENGTH,
  toReasonBody,
  toWithdrawBody,
} from './memberActionForm.js'

test('사유는 앞뒤 공백을 뗀 1~200자다', () => {
  assert.equal(REASON_MAX_LENGTH, 200)
  assert.equal(isReasonValid(''), false)
  assert.equal(isReasonValid(' \n\t '), false)
  assert.equal(isReasonValid('가'), true)
  assert.equal(isReasonValid('가'.repeat(200)), true)
  assert.equal(isReasonValid('가'.repeat(201)), false)
  assert.equal(isReasonValid(` ${'가'.repeat(200)} `), true)
})

test('글자 수는 서버와 maxlength 처럼 UTF-16 단위로 세어 이모지는 2자다', () => {
  assert.equal(isReasonValid('😀'.repeat(100)), true)
  assert.equal(isReasonValid('😀'.repeat(101)), false)
})

test('탈퇴 이메일은 앞뒤 공백을 뗀 값이 회원 이메일과 글자 그대로 같아야 한다', () => {
  const memberEmail = 'Kim@example.com'
  assert.equal(isWithdrawEmailMatched('Kim@example.com', memberEmail), true)
  assert.equal(isWithdrawEmailMatched('  Kim@example.com ', memberEmail), true)
  assert.equal(isWithdrawEmailMatched('kim@example.com', memberEmail), false)
  assert.equal(isWithdrawEmailMatched('Kim@example.co', memberEmail), false)
  assert.equal(isWithdrawEmailMatched('', memberEmail), false)
})

test('회원 이메일이 없으면 무엇을 입력해도 맞지 않는다', () => {
  for (const memberEmail of [null, undefined, '']) {
    for (const email of ['', ' ', 'null', 'undefined', 'kim@example.com']) {
      assert.equal(isWithdrawEmailMatched(email, memberEmail), false)
    }
  }
})

test('앞뒤 공백을 뗀 값만 보내고 다른 필드는 넣지 않는다', () => {
  assert.deepEqual(toReasonBody({ reason: ' 약관 위반 ', email: 'kim@example.com' }), { reason: '약관 위반' })
  assert.deepEqual(toWithdrawBody({ reason: ' 본인 요청 ', email: ' kim@example.com ', memberId: 12 }), {
    reason: '본인 요청',
    email: 'kim@example.com',
  })
})
