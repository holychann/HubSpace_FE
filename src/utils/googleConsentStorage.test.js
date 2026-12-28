// node --test 로 실행한다. 브라우저 sessionStorage 를 흉내 낸다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clearGoogleConsentRequests,
  consumeGoogleConsentDraft,
  consumeGoogleConsentReturnPath,
  hasPendingGoogleConsent,
  readGoogleConsentDraft,
  saveGoogleConsentRequest,
} from './googleConsentStorage.js'

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
  key: (index) => [...store.keys()][index] ?? null,
  get length() {
    return store.size
  },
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

test('시트에서_저장한_입력값은_폼_만들기에서_꺼내지_못한다', () => {
  saveGoogleConsentRequest({ eventTitle: 'MT' }, '/newsheet')
  assert.equal(consumeGoogleConsentDraft(), null)
  assert.deepEqual(consumeGoogleConsentDraft('/newsheet'), { eventTitle: 'MT' })
  // 한 번 꺼내면 지운다.
  assert.equal(consumeGoogleConsentDraft('/newsheet'), null)
})

test('입력값을_읽기만_하면_지우지_않는다', () => {
  saveGoogleConsentRequest({ eventTitle: 'MT' }, '/newsheet')
  assert.deepEqual(readGoogleConsentDraft('/newsheet'), { eventTitle: 'MT' })
  assert.deepEqual(consumeGoogleConsentDraft('/newsheet'), { eventTitle: 'MT' })
  assert.equal(readGoogleConsentDraft('/newsheet'), null)
})

test('폼에서_저장한_입력값은_시트_만들기에서_꺼내지_못한다', () => {
  const draft = { eventTitle: 'MT', selectedFields: ['이름', '학번', ''] }
  saveGoogleConsentRequest(draft)
  assert.equal(consumeGoogleConsentDraft('/newsheet'), null)
  assert.deepEqual(consumeGoogleConsentDraft(), draft)
})

test('경로를_주지_않으면_지금처럼_폼의_입력값을_꺼낸다', () => {
  saveGoogleConsentRequest({ eventTitle: '폼' })
  saveGoogleConsentRequest({ eventTitle: '시트' }, '/newsheet')
  assert.deepEqual(consumeGoogleConsentDraft(), { eventTitle: '폼' })
  assert.deepEqual(consumeGoogleConsentDraft('/newsheet'), { eventTitle: '시트' })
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

test('권한을_받으러_갔다가_그만둔_기록을_모두_지운다', () => {
  sessionStorage.setItem('resultContext', '조회 결과')
  for (const path of ['/newform', '/newsheet', '/dashboard', '/editsheet/812', '/editsheet/813']) {
    saveGoogleConsentRequest({ eventTitle: path }, path)
  }
  // 화면마다 나누기 전에 쓰던 키
  sessionStorage.setItem('googleConsentDraft', '{}')

  clearGoogleConsentRequests()
  // 다른 기능이 같은 탭에 둔 값은 그대로 둔다.
  assert.deepEqual([...store.keys()], ['resultContext'])
  assert.equal(hasPendingGoogleConsent(), false)
})

test('지울_기록이_없어도_로그인을_막지_않는다', () => {
  clearGoogleConsentRequests()
  assert.equal(store.size, 0)
})
