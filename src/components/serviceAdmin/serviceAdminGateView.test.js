import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getServiceAdminGateView } from './serviceAdminGateView.js'

test('관리자로 확인된 동안에만 관리 화면을 연다', () => {
  assert.equal(getServiceAdminGateView({ isAdmin: true, status: 'ready' }), 'open')
  assert.equal(getServiceAdminGateView({ isAdmin: false, status: 'ready' }), 'denied')
})

test('관리자 여부를 모르게 되면 확인 중 화면으로 바꾼다', () => {
  assert.equal(getServiceAdminGateView({ isAdmin: null, status: 'loading' }), 'checking')
  assert.equal(getServiceAdminGateView({ isAdmin: null, status: 'error' }), 'failed')
})

test('세션이 끝났으면 다른 값과 관계없이 로그인 화면으로 보낸다', () => {
  for (const isAdmin of [null, true, false]) {
    assert.equal(getServiceAdminGateView({ isAdmin, status: 'signedOut' }), 'signedOut')
  }
})
