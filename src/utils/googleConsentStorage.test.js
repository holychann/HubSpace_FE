// node --test 로 실행한다. 브라우저 sessionStorage 를 흉내 낸다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  consumeGoogleConsentDraft,
  consumeGoogleConsentReturnPath,
  hasPendingGoogleConsent,
  saveGoogleConsentRequest,
} from './googleConsentStorage.js'

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
}

beforeEach(() => store.clear())

test('돌아올 경로를 기억한다', () => {
  saveGoogleConsentRequest({}, '/newsheet')
  assert.equal(hasPendingGoogleConsent(), true)
  assert.equal(consumeGoogleConsentReturnPath(), '/newsheet')

  // 한 번 꺼내면 지운다. 남아 있으면 다음 로그인이 끝난 뒤 이전에 하던 화면으로 돌아간다.
  assert.equal(hasPendingGoogleConsent(), false)
  assert.equal(consumeGoogleConsentReturnPath(), null)
})

test('경로를 주지 않으면 폼 만들기로 돌아오고 입력값도 그대로 꺼낸다', () => {
  const draft = { eventTitle: 'MT 신청', selectedFields: ['name'] }
  saveGoogleConsentRequest(draft)
  assert.equal(consumeGoogleConsentReturnPath(), '/newform')
  assert.deepEqual(consumeGoogleConsentDraft(), draft)
})

test('허용한 경로만 돌려준다', () => {
  for (const path of ['/newform', '/newsheet', '/dashboard', '/editsheet/812345678901234567']) {
    saveGoogleConsentRequest({}, path)
    assert.equal(consumeGoogleConsentReturnPath(), path)
  }

  const rejected = [
    'https://evil.example',
    '//evil.example',
    '/editsheet/abc',
    '/admin',
    // 돌아갈 때 뒤에 ?googleConsent=… 를 붙이므로 쿼리나 # 이 이미 있으면 안 된다.
    '/newsheet?next=//evil.example',
    '/dashboard#top',
    '/editsheet/812?tab=1',
    '/editsheet/812#top',
    '/editsheet/',
    '/editsheet/812/',
    '/editsheet/812/../../admin',
    '/editsheet/812\n',
    'https://evil.example/editsheet/812',
    '//evil.example/editsheet/812',
    ' /newsheet',
    '',
  ]
  for (const path of rejected) {
    saveGoogleConsentRequest({}, path)
    assert.equal(consumeGoogleConsentReturnPath(), null, JSON.stringify(path))
  }
})
