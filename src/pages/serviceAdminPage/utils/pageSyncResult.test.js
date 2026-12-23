// 지금 동기화의 결과마다 무엇을 알리고 어느 화면을 다시 부를지를 API 계약 2.7절·6.4절·8.2절대로 정하는지 본다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ADMIN_SYNC_UNKNOWN_MESSAGE } from '../../../apis/requestTimeout.js'
import { getSyncFailure, getSyncResult, SYNC_FALLBACK_MESSAGE } from './pageSyncResult.js'
import { ServiceAdminError } from './serviceAdminRequest.js'

const serverError = (code, message, status = 200) =>
  new ServiceAdminError(message, { kind: 'server', code, status })

test('가져왔으면 새 응답 수를 알리고 화면을 다시 부른다', () => {
  const resultOf = (newResponseCount) =>
    getSyncResult({ synced: true, newResponseCount, errorCode: null, syncIssue: false })
  assert.deepEqual(resultOf(3), {
    succeeded: true,
    toast: '동기화했어요. 새 응답 3건을 가져왔어요.',
    next: 'reload',
  })
  assert.equal(resultOf(1284).toast, '동기화했어요. 새 응답 1,284건을 가져왔어요.')
  assert.deepEqual(resultOf(0), { succeeded: true, toast: '동기화했어요. 새 응답이 없어요.', next: 'reload' })
})

test('성공 응답이어도 가져오지 못했으면 이유와 함께 실패로 알리고 화면을 다시 부른다', () => {
  const resultOf = (errorCode) =>
    getSyncResult({ synced: false, newResponseCount: null, errorCode, syncIssue: true })
  assert.deepEqual(resultOf('GOOGLE_PERMISSION'), {
    succeeded: false,
    toast: '동기화에 실패했어요. (구글 권한 해제)',
    next: 'reload',
  })
  assert.equal(resultOf('FORM_NOT_FOUND').toast, '동기화에 실패했어요. (구글 폼 삭제)')
  assert.equal(resultOf('GOOGLE_UNAVAILABLE').toast, '동기화에 실패했어요. (구글 서버 응답 없음)')
  assert.equal(resultOf('INTERNAL').toast, '동기화에 실패했어요. (응답 저장 실패)')
  for (const code of ['SOMETHING_NEW', null]) assert.equal(resultOf(code).toast, '동기화에 실패했어요.')
})

test('시도하지 못했으면 서버 문구를 알리고, 없는 페이지면 목록으로, 종료됐으면 화면을 다시 부른다', () => {
  assert.deepEqual(getSyncFailure(serverError('EVENT-404', '조회 페이지가 존재하지 않습니다.')), {
    succeeded: false,
    toast: '조회 페이지가 존재하지 않습니다.',
    next: 'list',
  })
  const message = '자동 종료 시점이 지나 종료된 조회 페이지입니다.'
  assert.deepEqual(getSyncFailure(serverError('ADMIN-409', message)), {
    succeeded: false,
    toast: message,
    next: 'reload',
  })
})

test('끝났는지 모르면 다시 보내지 않고 확인하라고 알린 뒤 화면을 다시 부른다', () => {
  for (const error of [
    // 65초 초과, 504, 네트워크 오류
    new ServiceAdminError(ADMIN_SYNC_UNKNOWN_MESSAGE, { kind: 'unknown' }),
    // 동기화를 끝낸 뒤 작업 기록을 저장하지 못했을 수 있다.
    serverError('COMMON-500', '서버 내부 오류입니다.', 500),
    serverError(null, SYNC_FALLBACK_MESSAGE, 502),
  ]) {
    assert.deepEqual(getSyncFailure(error), {
      succeeded: false,
      toast: ADMIN_SYNC_UNKNOWN_MESSAGE,
      next: 'reload',
    })
  }
})

test('같은 요청이 진행 중이거나 관리자 권한을 잃었으면 아무것도 하지 않는다', () => {
  for (const error of [
    new ServiceAdminError('중복 요청 차단됨', { kind: 'duplicate' }),
    serverError('COMMON-403', '접근 권한이 없습니다.', 403),
  ]) {
    assert.deepEqual(getSyncFailure(error), { succeeded: false, toast: null, next: 'stay' })
  }
})

test('서버가 처리하지 않은 오류면 기본 문구만 알린다', () => {
  for (const error of [
    serverError('COMMON-400', '잘못된 입력 값입니다.', 400),
    // 로그인 확인에 실패해 보내지 못했다.
    new ServiceAdminError(SYNC_FALLBACK_MESSAGE, { kind: 'server' }),
  ]) {
    assert.deepEqual(getSyncFailure(error), { succeeded: false, toast: SYNC_FALLBACK_MESSAGE, next: 'stay' })
  }
})
