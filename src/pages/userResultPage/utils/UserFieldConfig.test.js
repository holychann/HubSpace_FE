import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatLookupDocumentTitle,
  formatResultDocumentTitle,
  getLookupDescription,
  getResultStatusScreen,
  getResultSuccessSubtitle,
  getUnavailableStatus,
  processUserResult,
} from './UserFieldConfig.js'

const formEvent = { eventType: 'FORM', searchColumns: ['이름', '학번'] }
const fileEvent = { eventType: 'FILE', searchColumns: ['이름', '학번'] }

test('이벤트 유형별 조회 화면 안내 문구를 구분한다', () => {
  assert.equal(getLookupDescription(formEvent), '신청할 때 입력한 정보로 접수 여부를 확인하세요.')
  assert.equal(getLookupDescription(fileEvent), '본인 정보를 입력해 등록된 내용을 확인하세요.')
})

test('이벤트 유형별 조회 성공 부제 문구를 구분한다', () => {
  assert.equal(getResultSuccessSubtitle(formEvent), '신청이 정상적으로 완료되었습니다.')
  assert.equal(getResultSuccessSubtitle(fileEvent), '명단에 등록된 정보를 확인했습니다.')
})

test('브라우저 탭 제목은 이벤트 제목과 접미사를 조합한다', () => {
  assert.equal(formatLookupDocumentTitle('여름 세미나 신청'), '여름 세미나 신청 | 허브스페이스')
  assert.equal(formatLookupDocumentTitle('여름 세미나 신청', '조회 결과'), '여름 세미나 신청 조회 결과 | 허브스페이스')
  assert.equal(formatLookupDocumentTitle('   '), '허브스페이스')
  assert.equal(formatLookupDocumentTitle(null, '조회 결과'), '허브스페이스')
})

test('검색 중 이벤트가 종료되면(EVENT-410) 오타 안내 대신 eventClosed 를 돌려준다', () => {
  const res = { success: false, error: { errorCode: 'EVENT-410', errorMessage: '종료된 이벤트입니다.' } }
  assert.deepEqual(processUserResult(res, formEvent), { userResultType: 'eventClosed' })
  assert.deepEqual(processUserResult(res, fileEvent), { userResultType: 'eventClosed' })
})

test('검색 중 이벤트가 삭제·부재이면(EVENT-404) 오타 안내 대신 eventNotFound 를 돌려준다', () => {
  const res = { success: false, error: { errorCode: 'EVENT-404', errorMessage: '이벤트가 존재하지 않습니다.' } }
  assert.deepEqual(processUserResult(res, formEvent), { userResultType: 'eventNotFound' })
  assert.deepEqual(processUserResult(res, fileEvent), { userResultType: 'eventNotFound' })
})

test('일반 미조회(DATA-404 등)는 이벤트 유형에 맞는 미조회 안내를 돌려준다', () => {
  const res = { success: false, error: { errorCode: 'DATA-404', errorMessage: '조회 결과가 없습니다.' } }
  assert.equal(processUserResult(res, formEvent).userResultType, 'notFound')
  assert.equal(processUserResult(res, formEvent).userResultTitle, '신청 정보를 찾지 못했어요.')
  assert.equal(processUserResult(res, fileEvent).userResultType, 'notFound')
  assert.equal(processUserResult(res, fileEvent).userResultTitle, '일치하는 정보가 없습니다.')
})

test('조회 성공이면 detail 과 answers 를 돌려준다', () => {
  const res = { success: true, data: { answers: { 이름: '조성찬', 학번: '24' } } }
  assert.deepEqual(processUserResult(res, fileEvent), {
    userResultType: 'detail',
    userDetailInfo: { 이름: '조성찬', 학번: '24' },
  })
})

test('이벤트 종료·삭제로 확정된 결과만 조회 불가 상태(getUnavailableStatus)를 돌려준다', () => {
  assert.equal(getUnavailableStatus({ userResultType: 'eventClosed' }), 'closed')
  assert.equal(getUnavailableStatus({ userResultType: 'eventNotFound' }), 'notFound')
  assert.equal(getUnavailableStatus({ userResultType: 'notFound' }), null)
  assert.equal(getUnavailableStatus({ userResultType: 'detail', userDetailInfo: {} }), null)
  assert.equal(getUnavailableStatus(null), null)
})

test('종료·삭제가 확정된 기록(unavailable)은 조회 상태와 관계없이 확정된 상태 안내 화면을 보여 준다', () => {
  const unavailable = { contextKind: 'unavailable', loading: false, hasFetchError: false, userSearchResult: null }

  assert.equal(getResultStatusScreen({ ...unavailable, unavailableStatus: 'closed' }), 'closed')
  assert.equal(getResultStatusScreen({ ...unavailable, unavailableStatus: 'notFound' }), 'notFound')
  // 확정 직후에는 화면에 남아 있는 이전 조회 상태가 섞여 들어올 수 있다.
  assert.equal(
    getResultStatusScreen({
      ...unavailable,
      unavailableStatus: 'closed',
      loading: true,
      hasFetchError: true,
      userSearchResult: { userResultType: 'detail', userDetailInfo: {} },
    }),
    'closed',
  )
})

test('결과 화면이 보여 줄 상태 안내 화면을 진입 상태와 조회 결과로 정한다', () => {
  const ready = { contextKind: 'ready', loading: false, hasFetchError: false }

  assert.equal(getResultStatusScreen({ contextKind: 'missingEventId', loading: false }), 'notFound')
  assert.equal(getResultStatusScreen({ ...ready, hasFetchError: true, userSearchResult: null }), 'error')
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: null }), 'error')
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'eventClosed' } }), 'closed')
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'eventNotFound' } }), 'notFound')
})

test('조회 중·조회 성공·일반 미조회·입력 화면 이동에서는 상태 안내 화면을 보여 주지 않는다', () => {
  const ready = { contextKind: 'ready', loading: false, hasFetchError: false }

  assert.equal(getResultStatusScreen({ ...ready, loading: true, userSearchResult: null }), null)
  // 다시 시도 직후에는 이전 오류 표시가 남아 있어도 조회 중 화면이 먼저다.
  assert.equal(getResultStatusScreen({ ...ready, loading: true, hasFetchError: true, userSearchResult: null }), null)
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'detail', userDetailInfo: {} } }), null)
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'notFound' } }), null)
  assert.equal(getResultStatusScreen({ contextKind: 'needsInput', loading: false }), null)
})

test('결과 화면 탭 제목은 상태 안내 화면에서 이벤트 제목 없이 허브스페이스만 둔다', () => {
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', null), '여름 세미나 신청 조회 결과 | 허브스페이스')
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', 'closed'), '허브스페이스')
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', 'notFound'), '허브스페이스')
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', 'error'), '허브스페이스')
  assert.equal(formatResultDocumentTitle(null, null), '허브스페이스')
})
