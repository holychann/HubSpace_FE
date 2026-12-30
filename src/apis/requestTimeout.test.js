import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SLOW_NOTICE_MS } from '../components/workOverlay/workOverlayStore.js'
import {
  ADMIN_SYNC_TIMEOUT_MS,
  ADMIN_SYNC_UNKNOWN_MESSAGE,
  ADMIN_WITHDRAW_TIMEOUT_MS,
  ADMIN_WITHDRAW_UNKNOWN_MESSAGE,
  DEFAULT_TIMEOUT_MS,
  FORM_CREATE_TIMEOUT_MS,
  getUploadTimeoutMs,
  isOfflineError,
  isResultUnknownError,
  isTimeoutError,
  OFFLINE_FAILURE_LIMIT_MS,
  SEARCH_TIMEOUT_MS,
} from './requestTimeout.js'

const NGINX_READ_TIMEOUT_MS = 60 * 1000
const LOAD_WAIT_TIMEOUT_MS = 30 * 1000

test('일반 요청은 늦어지고 있다는 안내가 나온 뒤에 끝난다', () => {
  assert.ok(DEFAULT_TIMEOUT_MS > SLOW_NOTICE_MS)
})

test('공개 조회는 백엔드의 명단 읽기 제한보다 먼저 끊지 않는다', () => {
  assert.ok(SEARCH_TIMEOUT_MS > LOAD_WAIT_TIMEOUT_MS)
})

test('폼 생성과 파일 업로드는 Nginx 제한보다 먼저 끊지 않는다', () => {
  assert.ok(FORM_CREATE_TIMEOUT_MS > NGINX_READ_TIMEOUT_MS)
  assert.ok(getUploadTimeoutMs(0) > NGINX_READ_TIMEOUT_MS)
  assert.ok(getUploadTimeoutMs(undefined) > NGINX_READ_TIMEOUT_MS)
})

test('탈퇴 처리는 65초를 기다려 Nginx 제한보다 먼저 끊지 않고, 끝났는지 모른다고 안내한다', () => {
  assert.equal(ADMIN_WITHDRAW_TIMEOUT_MS, 65 * 1000)
  assert.ok(ADMIN_WITHDRAW_TIMEOUT_MS > NGINX_READ_TIMEOUT_MS)
  assert.match(ADMIN_WITHDRAW_UNKNOWN_MESSAGE, /확인하지 못했어요.*같은 내용으로 다시 시도/)
})

test('지금 동기화도 65초를 기다리고, 끝났는지 모르면 다시 보내라고 하지 않는다', () => {
  assert.equal(ADMIN_SYNC_TIMEOUT_MS, 65 * 1000)
  assert.ok(ADMIN_SYNC_TIMEOUT_MS > NGINX_READ_TIMEOUT_MS)
  assert.match(ADMIN_SYNC_UNKNOWN_MESSAGE, /확인하지 못했어요.*작업 기록을 확인/)
  assert.doesNotMatch(ADMIN_SYNC_UNKNOWN_MESSAGE, /다시 시도/)
})

test('파일 업로드는 느린 회선(1Mbps)에서 보내는 시간만큼 더 기다린다', () => {
  // 25MB(서버 업로드 상한)를 1Mbps 로 보내면 약 210초 걸린다.
  const fileSize = 25 * 1024 * 1024
  const sendMs = (fileSize * 8) / 1000
  assert.ok(getUploadTimeoutMs(fileSize) >= sendMs + NGINX_READ_TIMEOUT_MS)
})

test('응답 없이 시간이 지난 오류만 시간 초과로 본다', () => {
  assert.equal(isTimeoutError({ code: 'ECONNABORTED' }), true)
  assert.equal(isTimeoutError({ code: 'ETIMEDOUT' }), true)
  assert.equal(isTimeoutError({ code: 'ERR_NETWORK' }), false)
  assert.equal(isTimeoutError({ code: 'ECONNABORTED', response: { status: 504 } }), false)
  assert.equal(isTimeoutError(undefined), false)
})

test('시간 초과, 응답 없이 끝난 axios 오류, 504 는 서버에서 끝났는지 모르는 상태로 본다', () => {
  assert.equal(isResultUnknownError({ code: 'ECONNABORTED' }), true)
  assert.equal(isResultUnknownError({ isAxiosError: true, code: 'ERR_NETWORK' }), true)
  assert.equal(isResultUnknownError({ isAxiosError: true, response: { status: 504 } }), true)
})

test('504 가 아닌 응답을 받았거나 axios 오류가 아니면 서버에서 끝났는지 모르는 상태로 보지 않는다', () => {
  for (const status of [400, 401, 500, 502, 503]) {
    assert.equal(isResultUnknownError({ isAxiosError: true, response: { status } }), false)
  }
  assert.equal(isResultUnknownError(new Error('중복 요청 차단됨')), false)
  assert.equal(isResultUnknownError(undefined), false)
})

const networkError = (config) => ({ isAxiosError: true, code: 'ERR_NETWORK', config })

test('보낼 때 이미 오프라인이었고 응답 없이 곧바로 끝난 요청은 서버에 닿지 않은 것으로 본다', () => {
  for (const _failedAfterMs of [0, OFFLINE_FAILURE_LIMIT_MS]) {
    const error = networkError({ _sentOffline: true, _failedAfterMs })
    assert.equal(isOfflineError(error), true)
    assert.equal(isResultUnknownError(error), false)
  }
})

test('보낼 때 오프라인이라고 했어도 곧바로 끝나지 않았거나 걸린 시간을 모르면 결과를 모른다', () => {
  // Nginx 가 60초에 끊은 504 는 CORS 헤더가 없어 응답 없는 실패로 보인다. 브라우저의 제한 시간보다 먼저 온다.
  for (const _failedAfterMs of [OFFLINE_FAILURE_LIMIT_MS + 1, NGINX_READ_TIMEOUT_MS, undefined]) {
    const error = networkError({ _sentOffline: true, _failedAfterMs })
    assert.equal(isOfflineError(error), false)
    assert.equal(isResultUnknownError(error), true)
  }
})

test('기다리는 사이 시계가 뒤로 가서 걸린 시간이 음수면 결과를 모른다', () => {
  const error = networkError({ _sentOffline: true, _failedAfterMs: -3540000 })
  assert.equal(isOfflineError(error), false)
  assert.equal(isResultUnknownError(error), true)
})

test('보낼 때 온라인이었거나 알 수 없으면 응답 없이 끝난 요청의 결과를 모른다', () => {
  for (const config of [{ _sentOffline: false, _failedAfterMs: 10 }, {}, undefined]) {
    const error = networkError(config)
    assert.equal(isOfflineError(error), false)
    assert.equal(isResultUnknownError(error), true)
  }
})

test('보낼 때 오프라인이라고 했어도 시간 초과까지 갔거나 응답을 받았으면 서버에 닿았을 수 있다', () => {
  const config = { _sentOffline: true, _failedAfterMs: 10 }
  const timeout = { isAxiosError: true, code: 'ECONNABORTED', config }
  const gatewayTimeout = { isAxiosError: true, response: { status: 504 }, config }
  for (const error of [timeout, gatewayTimeout]) {
    assert.equal(isOfflineError(error), false)
    assert.equal(isResultUnknownError(error), true)
  }
  assert.equal(isOfflineError({ isAxiosError: true, response: { status: 400 }, config }), false)
  assert.equal(isOfflineError(undefined), false)
})
