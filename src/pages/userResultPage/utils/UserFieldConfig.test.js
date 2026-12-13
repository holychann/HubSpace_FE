import { test } from 'node:test'
import assert from 'node:assert/strict'
import { processUserResult } from './UserFieldConfig.js'

const formEvent = { eventType: 'FORM', searchColumns: ['이름', '학번'] }
const fileEvent = { eventType: 'FILE', searchColumns: ['이름', '학번'] }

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
