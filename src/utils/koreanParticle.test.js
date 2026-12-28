import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getObjectParticle, getSubjectParticle } from './koreanParticle.js'

test('받침에_맞는_조사를_고른다', () => {
  assert.deepEqual([getSubjectParticle('학번'), getObjectParticle('학번')], ['이', '을'])
  assert.deepEqual([getSubjectParticle('전화번호'), getObjectParticle('전화번호')], ['가', '를'])
})

test('끝에_붙은_괄호_설명은_읽지_않고_그_앞의_글자를_본다', () => {
  assert.equal(getSubjectParticle('전화번호 (숫자만)'), '가')
  assert.equal(getSubjectParticle('학번（8자리）'), '이')
})

test('자모가_풀린_한글도_받침을_본다', () => {
  assert.equal(getSubjectParticle('학번'.normalize('NFD')), '이')
})

test('읽는_법을_알_수_없으면_둘을_함께_적는다', () => {
  for (const name of ['ID', '연락처2', '', '(비고)']) {
    assert.equal(getSubjectParticle(name), '이(가)', name)
    assert.equal(getObjectParticle(name), '을(를)', name)
  }
})
