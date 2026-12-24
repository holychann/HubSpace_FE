import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_RESULT, failResult, succeedResult, viewResult } from './serviceAdminResource.js'

const FIRST = { id: 0, keepsDataOnError: false }
const MEMBER = { id: 12, status: 'NORMAL', email: 'old@example.com' }

const load = () => succeedResult({ query: '12', request: FIRST, data: MEMBER })

test('처음 부르는 동안은 다시 부르는 중으로 보지 않는다', () => {
  assert.deepEqual(viewResult(EMPTY_RESULT, { query: '12', request: FIRST }), {
    data: null,
    lastData: null,
    error: null,
    refreshError: null,
    isRefreshing: false,
  })
})

test('다시 부르는 동안은 이전 내용을 두고 진행 중임을 알리며, 응답이 오면 끝난다', () => {
  const second = { id: 1, keepsDataOnError: false }
  const refreshing = viewResult(load(), { query: '12', request: second })
  assert.equal(refreshing.data, MEMBER)
  assert.equal(refreshing.isRefreshing, true)

  const locked = { ...MEMBER, status: 'LOCKED' }
  const done = viewResult(succeedResult({ query: '12', request: second, data: locked }), {
    query: '12',
    request: second,
  })
  assert.equal(done.data, locked)
  assert.equal(done.isRefreshing, false)
})

test('query 가 바뀌면 이전 내용을 지금 것으로 보이지 않는다', () => {
  const view = viewResult(load(), { query: '13', request: FIRST })
  assert.equal(view.data, null)
  assert.equal(view.lastData, MEMBER)
  assert.equal(view.isRefreshing, false)
})

test('다시 부르기에 실패하면 오류를 보이고, 화면을 지키는 요청이면 이전 내용을 그대로 둔다', () => {
  const error = new Error('회원 정보를 불러오지 못했어요.')

  const plain = { id: 1, keepsDataOnError: false }
  const failed = viewResult(failResult(load(), { query: '12', request: plain, error }), { query: '12', request: plain })
  assert.equal(failed.data, null)
  assert.equal(failed.error, error)
  assert.equal(failed.isRefreshing, false)

  // 탈퇴 모달과 입력이 떠 있는 동안 뒤에서 부른 것이다.
  const quiet = { id: 1, keepsDataOnError: true }
  const kept = viewResult(failResult(load(), { query: '12', request: quiet, error }), { query: '12', request: quiet })
  assert.equal(kept.data, MEMBER)
  assert.equal(kept.error, null)
  assert.equal(kept.refreshError, error)
  assert.equal(kept.isRefreshing, false)
})

test('내용을 지킨 채 실패한 것은 다음에 성공하면 지운다', () => {
  const quiet = { id: 1, keepsDataOnError: true }
  const failed = failResult(load(), { query: '12', request: quiet, error: new Error('끊김') })

  const next = { id: 2, keepsDataOnError: true }
  const done = succeedResult({ query: '12', request: next, data: MEMBER })
  assert.notEqual(viewResult(failed, { query: '12', request: next }).refreshError, null)
  assert.equal(viewResult(done, { query: '12', request: next }).refreshError, null)
  assert.equal(viewResult(failed, { query: '13', request: quiet }).refreshError, null)
})

test('보여 줄 이전 내용이 없으면 화면을 지키는 요청이어도 오류를 보인다', () => {
  const error = new Error('끊김')
  const quiet = { id: 1, keepsDataOnError: true }
  const view = viewResult(failResult(load(), { query: '13', request: quiet, error }), { query: '13', request: quiet })
  assert.equal(view.data, null)
  assert.equal(view.error, error)
})
