import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatAsOf,
  formatCount,
  formatDate,
  formatDateTime,
  formatElapsed,
  formatNextPolling,
  formatRange,
  formatSyncTime,
  getActionLabel,
  getEndDate,
  getHiddenPageCount,
  getLogAdminName,
  getLogNote,
  getLogTarget,
  getMemberCallName,
  getMemberName,
  getMemberStatusLabel,
  getPageStatusLabel,
  getPageTypeLabel,
  getPermissionLabel,
  getPageBeyondLast,
  hasSyncIssue,
  isUnexpectedlyEmpty,
  parseDay,
} from './serviceAdminFormat.js'

test('시각은 소수 초 자릿수와 관계없이 적힌 숫자 그대로 자른다', () => {
  for (const fraction of ['', '.5', '.512345', '.123456789']) {
    const value = `2026-12-23T00:05:31${fraction}`
    assert.equal(formatDate(value), '2026.12.23')
    assert.equal(formatDateTime(value), '2026.12.23 00:05')
  }
})

test('시각이 없거나 모르는 모양이면 - 로 보여 준다', () => {
  for (const value of [null, undefined, '', '2026-12-23', 'abc', 20261223]) {
    assert.equal(formatDate(value), '-')
    assert.equal(formatDateTime(value), '-')
  }
})

test('마지막 동기화는 연도 없이 적고, 없으면 기록 없음으로 보여 준다', () => {
  assert.equal(formatSyncTime('2026-12-22T21:30:12.1'), '12.22 21:30')
  for (const value of [null, undefined, '', 'abc']) assert.equal(formatSyncTime(value), '기록 없음')
})

test('현황의 기준 시각은 적힌 숫자 그대로 자르고, 없으면 비운다', () => {
  assert.equal(formatAsOf('2026-12-23T14:20:05'), '12.23 14:20 기준')
  assert.equal(formatAsOf('2026-12-23T00:00:00.123456'), '12.23 00:00 기준')
  assert.equal(formatAsOf('2028-02-29T23:59:59'), '02.29 23:59 기준')
})

test('현황의 기준 시각은 모양이 다르거나 달력과 시계에 없는 때면 비운다', () => {
  const values = [
    null,
    undefined,
    '',
    'abc',
    20261223,
    '2026-12-23',
    '2026-12-23 14:20:05',
    '2026-12-23T14:20',
    '2026-12-23T14:20:05Z',
    '2026-13-23T14:20:05',
    '2026-00-23T14:20:05',
    '2026-12-00T14:20:05',
    '2026-02-29T14:20:05',
    '2026-11-31T14:20:05',
    '2026-12-23T24:00:00',
    '2026-12-23T14:60:05',
    '2026-12-23T14:20:60',
  ]
  for (const value of values) assert.equal(formatAsOf(value), '', String(value))
})

test('날짜는 달력에 있는 날만 나눈다', () => {
  assert.deepEqual(parseDay('2026-12-05'), { year: '2026', month: '12', day: '05' })
  assert.deepEqual(parseDay('2028-02-29'), { year: '2028', month: '02', day: '29' })
  for (const value of [null, undefined, '', 'bad', 0, '2026-13-40', '2026-02-29', '2026-04-31', '2026-12-5']) {
    assert.equal(parseDay(value), null, String(value))
  }
})

// 서버 시각은 한국 시간이다. 기기 시간대가 달라도 같은 결과가 나오게 순간으로 견준다.
const NOW = new Date('2026-12-23T14:20:31+09:00')

test('마지막 동기화가 얼마나 지났는지 분·시간·일로 내려 적는다', () => {
  const cases = [
    ['2026-12-23T14:20:31', '방금 전'],
    ['2026-12-23T14:19:32', '방금 전'],
    ['2026-12-23T14:19:31.999999', '1분 전'],
    ['2026-12-23T13:50:00', '30분 전'],
    ['2026-12-23T13:20:32', '59분 전'],
    ['2026-12-23T13:20:31', '1시간 전'],
    ['2026-12-22T21:30:12', '16시간 전'],
    ['2026-12-22T14:20:32', '23시간 전'],
    ['2026-12-22T14:20:31', '1일 전'],
    ['2026-11-23T14:20:31', '30일 전'],
  ]
  for (const [value, expected] of cases) assert.equal(formatElapsed(value, NOW), expected, value)
  // 기기 시계가 서버보다 늦으면 앞선 시각으로 보인다.
  assert.equal(formatElapsed('2026-12-23T14:25:00', NOW), '방금 전')
  for (const value of [null, undefined, '']) assert.equal(formatElapsed(value, NOW), '기록 없음')
})

test('다음 자동 시도는 시각만 적고, 이미 지났으면 곧으로 보여 준다', () => {
  assert.equal(formatNextPolling('2026-12-23T14:30:12.000000', NOW), '14:30')
  assert.equal(formatNextPolling('2026-12-24T00:03:12', new Date('2026-12-23T23:58:00+09:00')), '00:03')
  for (const value of ['2026-12-23T14:20:31', '2026-12-23T14:19:50', '2026-12-22T14:30:12']) {
    assert.equal(formatNextPolling(value, NOW), '곧')
  }
  for (const value of [null, undefined, '']) assert.equal(formatNextPolling(value, NOW), null)
})

test('개수는 천 단위로 끊고, 없으면 - 로 보여 준다', () => {
  assert.equal(formatCount(0), '0')
  assert.equal(formatCount(1284), '1,284')
  assert.equal(formatCount(null), '-')
  assert.equal(formatCount(undefined), '-')
})

test('닉네임이 없으면 회원 번호로 부른다', () => {
  assert.equal(getMemberName({ id: 12, nickname: '김운영' }), '김운영')
  for (const nickname of [null, undefined, '', '  ']) {
    assert.equal(getMemberName({ id: 12, nickname }), '회원 #12')
  }
})

test('확인 모달에서는 닉네임이 없어도 회원으로 끝나게 부른다', () => {
  assert.equal(getMemberCallName({ id: 12, nickname: '김운영' }), '김운영 회원')
  assert.equal(getMemberCallName({ id: 12, nickname: null }), '#12 회원')
})

test('정한 값만 문구로 바꾸고 모르는 값은 - 로 보여 준다', () => {
  assert.equal(getMemberStatusLabel('NORMAL'), '정상')
  assert.equal(getMemberStatusLabel('LOCKED'), '이용 정지')
  assert.equal(getPermissionLabel('NOT_GRANTED'), '허용 안 함')
  assert.equal(getPermissionLabel('GRANTED'), '허용')
  assert.equal(getPermissionLabel('REVOKED'), '해제됨')
  assert.equal(getPageTypeLabel('FILE'), '파일')
  assert.equal(getPageTypeLabel('FORM'), '구글 폼')
  assert.equal(getPageStatusLabel('ACTIVE'), '진행 중')
  assert.equal(getPageStatusLabel('CLOSED'), '종료')
  assert.equal(getPageStatusLabel('DELETED'), '삭제')
  assert.equal(getActionLabel('MEMBER_LOCK'), '이용 정지')
  assert.equal(getActionLabel('MEMBER_UNLOCK'), '정지 해제')
  assert.equal(getActionLabel('MEMBER_WITHDRAW'), '탈퇴 처리')
  assert.equal(getActionLabel('PAGE_CLOSE'), '강제 종료')
  assert.equal(getActionLabel('PAGE_SYNC'), '지금 동기화')
  for (const getLabel of [getMemberStatusLabel, getPermissionLabel, getPageTypeLabel, getPageStatusLabel, getActionLabel]) {
    for (const value of ['SOMETHING_NEW', null, undefined, 'constructor']) assert.equal(getLabel(value), '-')
  }
})

test('동기화 이상은 진행 중인 페이지에서만 서버의 판정대로 본다', () => {
  assert.equal(hasSyncIssue({ status: 'ACTIVE', syncIssue: true }), true)
  assert.equal(hasSyncIssue({ status: 'ACTIVE', syncIssue: false }), false)
  assert.equal(hasSyncIssue({ status: 'CLOSED', syncIssue: true }), false)
  assert.equal(hasSyncIssue({ status: 'DELETED', syncIssue: true }), false)
  assert.equal(hasSyncIssue({ status: 'ACTIVE' }), false)
})

test('종료일은 진행 중이면 예정일, 종료면 종료한 날, 삭제면 삭제한 날이다', () => {
  const dates = {
    activeUntil: '2026-12-31T09:00:11',
    closedAt: '2026-12-24T09:00:11',
    deletedAt: '2026-12-26T09:00:11',
  }
  assert.equal(getEndDate({ status: 'ACTIVE', ...dates }), '2026.12.31')
  assert.equal(getEndDate({ status: 'CLOSED', ...dates }), '2026.12.24')
  assert.equal(getEndDate({ status: 'DELETED', ...dates }), '2026.12.26')
  // 삭제한 날이 없어도 종료한 날로 넘겨짚지 않는다.
  for (const deletedAt of [null, undefined]) {
    assert.equal(getEndDate({ status: 'DELETED', ...dates, deletedAt }), '-')
  }
  assert.equal(getEndDate({ status: 'ACTIVE', activeUntil: null, closedAt: null }), '-')
  assert.equal(getEndDate({ status: 'CLOSED', activeUntil: '2026-12-31T09:00:11', closedAt: null }), '-')
  assert.equal(getEndDate({ status: 'SOMETHING_NEW', ...dates }), '-')
})

test('기록의 대상은 종류와 지금 있는지에 따라 다르게 부르고, 있으면 그 상세로 잇는다', () => {
  assert.deepEqual(getLogTarget({ type: 'MEMBER', id: '12', name: '김운영', exists: true }), {
    text: '김운영',
    path: '/admin/members/12',
    isGone: false,
  })
  assert.deepEqual(getLogTarget({ type: 'MEMBER', id: '12', name: null, exists: true }), {
    text: '회원 #12',
    path: '/admin/members/12',
    isGone: false,
  })
  assert.deepEqual(getLogTarget({ type: 'MEMBER', id: '21', name: null, exists: false }), {
    text: '탈퇴한 회원 #21',
    path: null,
    isGone: true,
  })
  assert.deepEqual(getLogTarget({ type: 'PAGE', id: '812345678901234567', name: '겨울 MT 신청 확인', exists: true }), {
    text: '겨울 MT 신청 확인',
    path: '/admin/pages/812345678901234567',
    isGone: false,
  })
  assert.deepEqual(getLogTarget({ type: 'PAGE', id: '812345678901234567', name: null, exists: false }), {
    text: '삭제된 조회 페이지',
    path: null,
    isGone: true,
  })
  assert.deepEqual(getLogTarget({ type: 'SOMETHING_NEW', id: '1', name: null, exists: true }), {
    text: '-',
    path: null,
    isGone: false,
  })
})

test('지금 동기화 기록은 사유 대신 결과를 적는다', () => {
  const noteOf = (log) => getLogNote({ action: 'PAGE_SYNC', reason: null, ...log })
  assert.equal(noteOf({ result: 'SUCCESS', newResponseCount: 3 }), '성공 · 새 응답 3건')
  assert.equal(noteOf({ result: 'SUCCESS', newResponseCount: 1284 }), '성공 · 새 응답 1,284건')
  for (const newResponseCount of [0, null, undefined]) {
    assert.equal(noteOf({ result: 'SUCCESS', newResponseCount }), '성공 · 새 응답 없음')
  }
  assert.equal(noteOf({ result: 'FAILED', syncErrorCode: 'GOOGLE_PERMISSION' }), '실패 · 구글 권한 해제')
  assert.equal(noteOf({ result: 'FAILED', syncErrorCode: 'FORM_NOT_FOUND' }), '실패 · 구글 폼 삭제')
  assert.equal(noteOf({ result: 'FAILED', syncErrorCode: 'GOOGLE_UNAVAILABLE' }), '실패 · 구글 서버 응답 없음')
  assert.equal(noteOf({ result: 'FAILED', syncErrorCode: 'INTERNAL' }), '실패 · 응답 저장 실패')
  for (const syncErrorCode of [null, 'SOMETHING_NEW']) {
    assert.equal(noteOf({ result: 'FAILED', syncErrorCode }), '실패')
  }
  assert.equal(noteOf({ result: 'SOMETHING_NEW' }), '-')
})

test('다른 기록은 사유를 그대로 적고, 없으면 - 로 보여 준다', () => {
  const log = { action: 'MEMBER_WITHDRAW', result: 'IN_PROGRESS', reason: '본인 요청 · 이메일' }
  assert.equal(getLogNote(log), '본인 요청 · 이메일')
  assert.equal(getLogNote({ ...log, reason: null }), '-')
  assert.equal(getLogNote({ action: 'PAGE_CLOSE', result: 'SUCCESS', reason: '신고 접수' }), '신고 접수')
})

test('관리자는 닉네임이 없거나 지금 없는 회원이면 번호로 부른다', () => {
  assert.equal(getLogAdminName({ id: 1, nickname: '관리자', exists: true }), '관리자')
  assert.equal(getLogAdminName({ id: 1, nickname: null, exists: true }), '관리자 #1')
  assert.equal(getLogAdminName({ id: 1, nickname: '관리자', exists: false }), '관리자 #1')
})

test('목록 아래에 이번 페이지의 범위를 적는다', () => {
  const content = Array.from({ length: 16 })
  assert.equal(formatRange({ page: 0, size: 20, totalElements: 16, content }, '명'), '16명 중 1–16')
  assert.equal(formatRange({ page: 2, size: 20, totalElements: 1056, content }, '건'), '1,056건 중 41–56')
  assert.equal(formatRange({ page: 0, size: 20, totalElements: 0, content: [] }, '명'), '0명')
})

test('내려받지 못한 조회 페이지 수를 센다', () => {
  assert.equal(getHiddenPageCount({ totalPageCount: 112, pages: Array.from({ length: 100 }) }), 12)
  assert.equal(getHiddenPageCount({ totalPageCount: 5, pages: Array.from({ length: 5 }) }), 0)
})

test('범위를 넘은 페이지면 마지막 페이지 번호를 알려 준다', () => {
  assert.equal(getPageBeyondLast({ content: [], page: 5, totalElements: 42, totalPages: 3 }), 3)
  assert.equal(getPageBeyondLast({ content: [], page: 0, totalElements: 0, totalPages: 0 }), null)
  assert.equal(getPageBeyondLast({ content: [1], page: 2, totalElements: 41, totalPages: 3 }), null)
  // 마지막 페이지인데도 비어 있으면 같은 페이지를 끝없이 다시 부르지 않는다.
  assert.equal(getPageBeyondLast({ content: [], page: 2, totalElements: 42, totalPages: 3 }), null)
})

test('남은 항목이 있는 범위 안의 페이지가 비어 있으면 다시 읽어야 한다고 본다', () => {
  // 개수를 센 뒤 목록을 읽기 전에 항목이 지워지면 21건 2페이지인데 2번째 페이지가 비어 온다.
  assert.equal(isUnexpectedlyEmpty({ content: [], page: 1, totalElements: 21, totalPages: 2 }), true)
  assert.equal(isUnexpectedlyEmpty({ content: [1], page: 1, totalElements: 21, totalPages: 2 }), false)
  // 정말 비었거나, 범위를 넘어 마지막 페이지로 옮길 때는 아니다.
  assert.equal(isUnexpectedlyEmpty({ content: [], page: 0, totalElements: 0, totalPages: 0 }), false)
  assert.equal(isUnexpectedlyEmpty({ content: [], page: 2, totalElements: 21, totalPages: 2 }), false)
})
