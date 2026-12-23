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
  isTimeoutError,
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
