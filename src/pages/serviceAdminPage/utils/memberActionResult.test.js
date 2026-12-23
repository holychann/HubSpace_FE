// 조치 결과마다 모달을 둘지, 상세를 다시 부를지, 목록으로 갈지를 API 계약 8.2절의 표대로 정하는지 본다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ADMIN_WITHDRAW_UNKNOWN_MESSAGE, TIMEOUT_MESSAGE } from '../../../apis/requestTimeout.js'
import { getActionFailure, getActionSuccess } from './memberActionResult.js'
import { ServiceAdminError } from './serviceAdminRequest.js'

const ACTIONS = ['lock', 'unlock', 'withdraw', 'close']
const serverError = (code, message, status = 200) =>
  new ServiceAdminError(message, { kind: 'server', code, status })

test('정지와 해제에 성공하면 모달을 닫고 상세를 다시 부른다', () => {
  assert.deepEqual(getActionSuccess('lock'), { next: 'reload', toast: '이용을 정지했어요.' })
  assert.deepEqual(getActionSuccess('unlock'), { next: 'reload', toast: '이용 정지를 풀었어요.' })
})

test('탈퇴에 성공하면 회원 목록으로 간다', () => {
  assert.deepEqual(getActionSuccess('withdraw'), { next: 'list', toast: '탈퇴 처리했어요.' })
})

test('강제 종료에 성공하면 모달을 닫고 상세를 다시 부른다', () => {
  assert.deepEqual(getActionSuccess('close'), { next: 'reload', toast: '조회 페이지를 강제 종료했어요.' })
})

test('ADMIN-400 은 모달 안에 문구를 보이고 입력을 남긴다', () => {
  for (const action of ACTIONS) {
    assert.deepEqual(getActionFailure(action, serverError('ADMIN-400', '문구')), { next: 'stay', inline: '문구' })
  }
})

// 화면을 연 뒤 회원의 이메일이 바뀐 경우다. 예전 이메일과 비교하면 새 이메일을 입력해도 버튼이 켜지지 않는다.
test('탈퇴의 ADMIN-422 는 모달과 입력을 남긴 채 회원 정보를 다시 부른다', () => {
  assert.deepEqual(getActionFailure('withdraw', serverError('ADMIN-422', '이메일이 달라요.')), {
    next: 'stay',
    inline: '이메일이 달라요.',
    refresh: true,
  })
})

test('ADMIN-403 과 ADMIN-409 는 문구를 토스트로 보이고 상세를 다시 부른다', () => {
  for (const action of ACTIONS) {
    for (const code of ['ADMIN-403', 'ADMIN-409']) {
      assert.deepEqual(getActionFailure(action, serverError(code, '문구')), { next: 'reload', toast: '문구' })
    }
  }
})

test('USER-404 는 문구를 보이고 목록으로 간다', () => {
  for (const action of ACTIONS) {
    assert.deepEqual(getActionFailure(action, serverError('USER-404', '회원이 존재하지 않습니다.')), {
      next: 'list',
      toast: '회원이 존재하지 않습니다.',
    })
  }
})

test('강제 종료하려던 페이지가 없으면(EVENT-404) 문구를 보이고 목록으로 간다', () => {
  const message = '조회 페이지가 존재하지 않습니다.'
  assert.deepEqual(getActionFailure('close', serverError('EVENT-404', message)), { next: 'list', toast: message })
})

test('탈퇴의 ADMIN-500 은 서버 문구를 보이고 같은 내용으로 다시 보낼 수 있게 남긴다', () => {
  assert.deepEqual(getActionFailure('withdraw', serverError('ADMIN-500', '끝내지 못했습니다.')), {
    next: 'stay',
    inline: '끝내지 못했습니다.',
  })
})

test('탈퇴가 끝났는지 모르거나 서버 오류로 끝나면 모달과 입력을 남긴다', () => {
  for (const error of [
    new ServiceAdminError(ADMIN_WITHDRAW_UNKNOWN_MESSAGE, { kind: 'unknown' }),
    serverError('COMMON-500', '서버 내부 오류입니다.', 500),
    serverError(null, '기본 문구', 502),
  ]) {
    assert.deepEqual(getActionFailure('withdraw', error), {
      next: 'stay',
      inline: ADMIN_WITHDRAW_UNKNOWN_MESSAGE,
    })
  }
})

test('정지·해제·강제 종료의 결과를 모르면 문구를 토스트로 보이고 상세를 다시 부른다', () => {
  for (const action of ['lock', 'unlock', 'close']) {
    const error = new ServiceAdminError(TIMEOUT_MESSAGE, { kind: 'unknown' })
    assert.deepEqual(getActionFailure(action, error), { next: 'reload', toast: TIMEOUT_MESSAGE })
  }
})

test('관리자 권한을 잃었거나 같은 요청이 진행 중이면 아무것도 보이지 않는다', () => {
  for (const action of ACTIONS) {
    assert.deepEqual(getActionFailure(action, serverError('COMMON-403', '접근 권한이 없습니다.', 403)), {
      next: 'stay',
    })
    assert.deepEqual(
      getActionFailure(action, new ServiceAdminError('중복 요청 차단됨', { kind: 'duplicate' })),
      { next: 'stay' },
    )
  }
})

test('코드가 없거나 모르는 코드면 서버 문구 대신 기본 문구를 보이고 모달을 남긴다', () => {
  for (const error of [
    serverError(null, '기본 문구', 400),
    serverError('COMMON-400', '잘못된 입력 값입니다.', 400),
    serverError('SOMETHING-1', '모르는 문구'),
  ]) {
    assert.deepEqual(getActionFailure('lock', error), {
      next: 'stay',
      inline: '이용을 정지하지 못했어요. 잠시 후 다시 시도해 주세요.',
    })
    assert.deepEqual(getActionFailure('unlock', error), {
      next: 'stay',
      inline: '이용 정지를 풀지 못했어요. 잠시 후 다시 시도해 주세요.',
    })
    assert.deepEqual(getActionFailure('withdraw', error), {
      next: 'stay',
      inline: '탈퇴 처리를 하지 못했어요. 잠시 후 다시 시도해 주세요.',
    })
    assert.deepEqual(getActionFailure('close', error), {
      next: 'stay',
      inline: '조회 페이지를 강제 종료하지 못했어요. 잠시 후 다시 시도해 주세요.',
    })
  }
})
