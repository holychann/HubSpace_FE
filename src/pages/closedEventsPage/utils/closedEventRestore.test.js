import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getRestoreBlockedReason, getRestoreNotice, toRestoreFailure } from './closedEventRestore.js'

const NOW = new Date(2026, 11, 25, 15, 0, 0)
const FUTURE = '2027-01-13T01:30:00'
const PAST = '2026-12-20T09:00:00'

test('서버가 복구할 수 있다고 하면 막는 이유가 없다', () => {
  assert.equal(getRestoreBlockedReason({ closedByAdmin: false, restorable: true, activeUntil: FUTURE }, NOW), null)
})

test('서버 판정이 있으면 기기 시계로 다시 판단하지 않는다', () => {
  // 기기 시계가 빠르거나 시간대가 달라 지난 것처럼 보여도 서버 값을 따른다. 예정 시각이 없는 예전 페이지도 같다.
  assert.equal(getRestoreBlockedReason({ closedByAdmin: false, restorable: true, activeUntil: PAST }, NOW), null)
  assert.equal(getRestoreBlockedReason({ closedByAdmin: false, restorable: true, activeUntil: null }, NOW), null)
  assert.equal(
    getRestoreBlockedReason({ closedByAdmin: false, restorable: false, activeUntil: FUTURE }, NOW),
    '복구 기한 만료',
  )
})

test('관리자가 종료한 페이지는 기한이 남아 있어도 관리자 종료를 이유로 알린다', () => {
  for (const restorable of [false, true, undefined]) {
    assert.equal(
      getRestoreBlockedReason({ closedByAdmin: true, restorable, activeUntil: FUTURE }, NOW),
      '관리자에 의해 종료됨',
      String(restorable),
    )
  }
})

test('구 서버 응답처럼 restorable 이 없으면 자동 종료 예정 시각이 남았는지로 판단한다', () => {
  assert.equal(getRestoreBlockedReason({ activeUntil: FUTURE }, NOW), null)
  assert.equal(getRestoreBlockedReason({ activeUntil: PAST }, NOW), '복구 기한 만료')
  // 같은 날이면 시각까지 본다. 예정 시각이 된 순간부터는 복구할 수 없다.
  assert.equal(getRestoreBlockedReason({ activeUntil: '2026-12-25T15:00:01' }, NOW), null)
  assert.equal(getRestoreBlockedReason({ activeUntil: '2026-12-25T15:00:00' }, NOW), '복구 기한 만료')
  // boolean 이 아닌 값은 서버 판정으로 보지 않는다.
  assert.equal(getRestoreBlockedReason({ restorable: null, activeUntil: FUTURE }, NOW), null)
  for (const activeUntil of [null, undefined, '', 'invalid', '2027-02-31T09:00:00']) {
    assert.equal(getRestoreBlockedReason({ activeUntil }, NOW), '복구 기한 만료', String(activeUntil))
  }
})

test('복구 확인 문구는 원래 자동 종료일까지만 유지된다고 알린다', () => {
  assert.equal(getRestoreNotice(FUTURE), '조회 링크가 다시 열리며, 원래 자동 종료일(1월 13일)까지 유지됩니다.')
  for (const activeUntil of [null, undefined, '', 'invalid']) {
    assert.equal(getRestoreNotice(activeUntil), '조회 링크가 다시 열립니다.', String(activeUntil))
  }
})

test('복구 실패 문구는 서버 오류 문구를 먼저 쓰고, 없으면 요청 오류나 기본 문구를 쓴다', () => {
  const body = {
    success: false,
    error: { errorCode: 'EVENT-403', errorMessage: '해당 조회 페이지에 대한 권한이 없습니다.' },
    message: '다른 문구',
  }
  assert.equal(toRestoreFailure(body, 'Network Error').message, '해당 조회 페이지에 대한 권한이 없습니다.')
  assert.equal(toRestoreFailure({ success: false, message: '서버 문구' }, 'Network Error').message, '서버 문구')
  // 응답이 없거나(네트워크 오류) 본문이 HTML 이면 요청 오류의 문구를 쓴다.
  assert.equal(toRestoreFailure(undefined, 'Network Error').message, 'Network Error')
  assert.equal(toRestoreFailure('<html></html>', 'Bad Gateway').message, 'Bad Gateway')
  assert.equal(toRestoreFailure({ success: false, error: null }).message, '페이지 복구에 실패했습니다.')
})

test('서버 내부 오류(500)처럼 오류 문구가 본문 최상위에 와도 그 문구를 쓴다', () => {
  // GlobalExceptionHandler 의 500 은 error 로 감싸지 않은 { errorCode, errorMessage } 다.
  const failure = toRestoreFailure(
    { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' },
    'Request failed with status code 500',
  )
  assert.deepEqual(failure, { message: '서버 내부 오류입니다.', isMissing: false, rowPatch: null })
  // 둘 다 있으면 error 안의 문구가 먼저다.
  assert.equal(toRestoreFailure({ error: { errorMessage: '안쪽' }, errorMessage: '바깥쪽' }).message, '안쪽')
})

test('복구할 수 없게 된 이유에 맞춰 행의 상태를 고친다', () => {
  const failWith = (errorCode) => toRestoreFailure({ success: false, error: { errorCode, errorMessage: '문구' } })

  const expired = failWith('EVENT-409-EXPIRED')
  assert.equal(expired.isMissing, false)
  assert.equal(getRestoreBlockedReason({ restorable: true, activeUntil: FUTURE, ...expired.rowPatch }, NOW), '복구 기한 만료')

  const byAdmin = failWith('EVENT-403-ADMIN')
  assert.equal(byAdmin.isMissing, false)
  assert.equal(
    getRestoreBlockedReason({ restorable: true, activeUntil: FUTURE, ...byAdmin.rowPatch }, NOW),
    '관리자에 의해 종료됨',
  )

  assert.equal(failWith('EVENT-404').isMissing, true)

  // 권한 없음·이용 정지처럼 행의 상태와 관계없는 오류는 행을 그대로 둔다.
  for (const errorCode of ['EVENT-403', 'USER-403', undefined]) {
    const { rowPatch, isMissing } = failWith(errorCode)
    assert.equal(rowPatch, null, String(errorCode))
    assert.equal(isMissing, false, String(errorCode))
  }
})
