import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  classifySummaryError,
  createEventDetailState,
  getEventDetailViewState,
  getReusableEventDetail,
  isLoadedForVisit,
  isSameEventId,
  isValidEventDetail,
  PAGE_LOAD_TOKEN,
  pickEventDetailState,
  readEventDetailResponse,
} from './eventDetailReuse.js'

const formDetail = { eventId: 123, eventTitle: '여름 세미나 신청', eventType: 'FORM', searchColumns: ['이름', '학번'] }
const fileDetail = { eventId: 'preview-file-002', eventTitle: '장학금 선발 결과', eventType: 'FILE', searchColumns: ['이름', '학번'] }

test('같은 페이지 로드에서 같은 이벤트로 돌아오면 저장한 정보를 다시 쓴다', () => {
  // 숫자 eventId 와 주소의 문자열 eventId 가 같은 값이면 같은 이벤트로 본다
  assert.equal(getReusableEventDetail(createEventDetailState('123', formDetail), '123'), formDetail)
  assert.equal(getReusableEventDetail(createEventDetailState(123, formDetail), '123'), formDetail)
  assert.equal(getReusableEventDetail(createEventDetailState('preview-file-002', fileDetail), 'preview-file-002'), fileDetail)
})

test('저장한 state 에는 사용자가 입력한 값을 함께 둘 수 있다', () => {
  const state = { userSearchData: { 이름: '조성찬' }, ...createEventDetailState('123', formDetail) }
  assert.equal(getReusableEventDetail(state, '123'), formDetail)
  assert.deepEqual(state.userSearchData, { 이름: '조성찬' })
})

test('다른 이벤트의 정보는 다시 쓰지 않는다', () => {
  assert.equal(getReusableEventDetail(createEventDetailState('123', formDetail), '124'), null)
  // 기록한 eventId 는 맞아도 정보 안의 eventId 가 다르면 쓰지 않는다
  assert.equal(getReusableEventDetail(createEventDetailState('124', formDetail), '124'), null)
  // 정보에 eventId 가 없으면 어느 이벤트의 것인지 알 수 없다
  const { eventId: _omitted, ...withoutEventId } = formDetail
  assert.equal(getReusableEventDetail(createEventDetailState('123', withoutEventId), '123'), null)
})

test('새로고침하거나 다른 페이지 로드에서 저장한 정보는 다시 쓰지 않는다', () => {
  const savedBeforeReload = createEventDetailState('123', formDetail, 'previous-page-load')
  assert.notEqual(PAGE_LOAD_TOKEN, 'previous-page-load')
  assert.equal(getReusableEventDetail(savedBeforeReload, '123'), null)

  // 토큰이 빠진 state(이전 버전이 남긴 기록 등)
  assert.equal(getReusableEventDetail({ eventDetail: formDetail }, '123'), null)
  assert.equal(getReusableEventDetail({ eventDetail: formDetail, eventDetailSource: { eventId: '123' } }, '123'), null)
})

test('주소로 바로 들어오면 저장한 정보가 없어 다시 받는다', () => {
  for (const state of [undefined, null, {}, { userSearchData: { 이름: '조성찬' } }, 'state']) {
    assert.equal(getReusableEventDetail(state, '123'), null)
  }
})

test('형식이 깨진 정보는 다시 쓰지 않는다', () => {
  const broken = [
    null,
    { ...formDetail, eventType: 'SURVEY' },
    { ...formDetail, eventType: undefined },
    { ...formDetail, searchColumns: '이름' },
    { ...formDetail, searchColumns: undefined },
  ]
  for (const detail of broken) {
    assert.equal(getReusableEventDetail(createEventDetailState('123', detail), '123'), null)
  }
})

test('eventId 가 없으면 재사용하지 않고 notFound 상태를 유지한다', () => {
  for (const eventId of [null, undefined, '']) {
    assert.equal(getReusableEventDetail(createEventDetailState('123', formDetail), eventId), null)
    assert.deepEqual(getEventDetailViewState({ eventId, loaded: null, reusableEventDetail: formDetail }), {
      eventDetail: null,
      loading: false,
      error: '조회 페이지 ID가 없습니다',
      errorStatus: 'notFound',
    })
  }
})

test('결과 화면은 받은 토큰을 그대로 돌려줘, 결과 화면을 새로고침한 뒤 돌아가면 다시 받는다', () => {
  const sameLoad = { eventId: '123', userSearchData: {}, ...createEventDetailState('123', formDetail) }
  assert.equal(getReusableEventDetail(pickEventDetailState(sameLoad), '123'), formDetail)

  const reloadedResult = { eventId: '123', userSearchData: {}, ...createEventDetailState('123', formDetail, 'previous-page-load') }
  assert.equal(getReusableEventDetail(pickEventDetailState(reloadedResult), '123'), null)

  assert.deepEqual(pickEventDetailState(null), { eventDetail: undefined, eventDetailSource: undefined })
})

test('서버의 64비트 eventId 는 문자열로 읽은 값만 정확히 비교한다', () => {
  const urlEventId = '735412345678901234'
  const detail = { ...formDetail, eventId: urlEventId }
  assert.equal(isSameEventId(urlEventId, urlEventId), true)
  assert.equal(getReusableEventDetail(createEventDetailState(urlEventId, detail), urlEventId), detail)

  // 끝자리만 다른 이벤트는 다른 이벤트다
  assert.equal(isSameEventId(urlEventId, '735412345678901235'), false)
  assert.equal(getReusableEventDetail(createEventDetailState(urlEventId, detail), '735412345678901235'), null)
  // 기록은 B 인데 정보 안의 eventId 가 끝자리만 다른 A 이면 쓰지 않는다
  const otherDetail = { ...formDetail, eventId: '735412345678901235' }
  assert.equal(getReusableEventDetail(createEventDetailState(urlEventId, otherDetail), urlEventId), null)
})

test('JSON 숫자로 읽어 끝자리가 이미 바뀐 eventId 는 어느 이벤트의 것인지 알 수 없어 쓰지 않는다', () => {
  const urlEventId = '735412345678901234'
  const { eventId } = JSON.parse(`{"eventId":${urlEventId}}`)
  assert.equal(eventId, 735412345678901200)
  assert.equal(isSameEventId(eventId, urlEventId), false)
  assert.equal(isSameEventId(eventId, '735412345678901200'), false)
  assert.equal(getReusableEventDetail(createEventDetailState(urlEventId, { ...formDetail, eventId }), urlEventId), null)
})

test('eventId 비교는 같은 값일 때만 같다고 본다', () => {
  assert.equal(isSameEventId(123, '123'), true)
  assert.equal(isSameEventId('123', '123'), true)
  assert.equal(isSameEventId(123, '0123'), false)
  assert.equal(isSameEventId(12.5, '12.5'), false)
  assert.equal(isSameEventId(undefined, 'undefined'), false)
  assert.equal(isSameEventId(null, 'null'), false)
  assert.equal(isSameEventId(735412345678901200, 'preview-735412345678901200'), false)
})

test('이벤트 정보 형식 검사', () => {
  assert.equal(isValidEventDetail(formDetail), true)
  assert.equal(isValidEventDetail(fileDetail), true)
  assert.equal(isValidEventDetail({ ...formDetail, searchColumns: [] }), true)
  assert.equal(isValidEventDetail({ ...formDetail, displayColumns: ['합격 여부'] }), true)
  assert.equal(isValidEventDetail({ ...formDetail, displayColumns: null, eventTitle: null }), true)
  for (const detail of [null, undefined, 'FORM', { eventType: 'FORM' }, { searchColumns: [] }]) {
    assert.equal(isValidEventDetail(detail), false)
  }
})

test('화면에 그릴 수 없는 검색 항목·제목·표시 항목은 거부한다', () => {
  const broken = [
    { ...formDetail, searchColumns: [{}] },
    { ...formDetail, searchColumns: [123] },
    { ...formDetail, searchColumns: [null] },
    { ...formDetail, searchColumns: ['이름', undefined] },
    { ...formDetail, eventTitle: {} },
    { ...formDetail, eventTitle: 123 },
    { ...formDetail, displayColumns: [{}] },
    { ...formDetail, displayColumns: '합격 여부' },
  ]
  for (const detail of broken) {
    assert.equal(isValidEventDetail(detail), false)
    assert.equal(getReusableEventDetail(createEventDetailState('123', detail), '123'), null)
    assert.throws(() => readEventDetailResponse({ success: true, data: detail }), /조회 페이지를 불러오지 못했습니다/)
  }
})

test('불러온 결과가 지금 eventId 의 것일 때만 보여 주고, 아니면 불러오는 중이다', () => {
  const loaded = { eventId: '123', eventDetail: formDetail, error: null, errorStatus: null }
  assert.deepEqual(getEventDetailViewState({ eventId: '123', loaded, reusableEventDetail: null }), {
    eventDetail: formDetail,
    loading: false,
    error: null,
    errorStatus: null,
  })
  // eventId 가 바뀐 직후에는 이전 이벤트의 정보를 보여 주지 않는다
  assert.deepEqual(getEventDetailViewState({ eventId: '124', loaded, reusableEventDetail: null }), {
    eventDetail: null,
    loading: true,
    error: null,
    errorStatus: null,
  })
  const failed = { eventId: '124', eventDetail: null, error: '조회 페이지를 불러오지 못했습니다', errorStatus: 'error' }
  assert.deepEqual(getEventDetailViewState({ eventId: '124', loaded: failed, reusableEventDetail: null }), {
    eventDetail: null,
    loading: false,
    error: '조회 페이지를 불러오지 못했습니다',
    errorStatus: 'error',
  })
  const closed = { eventId: '125', eventDetail: null, error: '종료된 조회 페이지입니다.', errorStatus: 'closed' }
  assert.deepEqual(getEventDetailViewState({ eventId: '125', loaded: closed, reusableEventDetail: null }), {
    eventDetail: null,
    loading: false,
    error: '종료된 조회 페이지입니다.',
    errorStatus: 'closed',
  })
})

test('불러온 결과는 그 방문(location.key)에서만 쓰고, 다시 쓸 정보가 있으면 그것을 먼저 쓴다', () => {
  const failedB = {
    eventId: 'B',
    locationKey: 'k1',
    eventDetail: null,
    error: 'Request failed with status code 500',
    errorStatus: 'error',
  }
  const detailA = { ...formDetail, eventId: 'A' }
  const detailB = { ...formDetail, eventId: 'B' }

  // B 를 처음 방문해 500 으로 실패
  assert.deepEqual(getEventDetailViewState({ eventId: 'B', locationKey: 'k1', loaded: failedB, reusableEventDetail: null }), {
    eventDetail: null,
    loading: false,
    error: 'Request failed with status code 500',
    errorStatus: 'error',
  })
  // 같은 화면에서 A 로 이동하면 A 의 복귀 정보를 쓴다(loaded 는 B 실패로 남아 있다)
  assert.deepEqual(getEventDetailViewState({ eventId: 'A', locationKey: 'k2', loaded: failedB, reusableEventDetail: detailA }), {
    eventDetail: detailA,
    loading: false,
    error: null,
    errorStatus: null,
  })
  // B 로 다시 이동하면 지난 실패를 보여 주지 않고 다시 불러온다
  assert.deepEqual(getEventDetailViewState({ eventId: 'B', locationKey: 'k3', loaded: failedB, reusableEventDetail: null }), {
    eventDetail: null,
    loading: true,
    error: null,
    errorStatus: null,
  })
  // B 에 다시 쓸 정보가 있으면 지난 실패에 가리지 않고 바로 보여 준다
  for (const locationKey of ['k1', 'k3']) {
    assert.deepEqual(getEventDetailViewState({ eventId: 'B', locationKey, loaded: failedB, reusableEventDetail: detailB }), {
      eventDetail: detailB,
      loading: false,
      error: null,
      errorStatus: null,
    })
  }
  assert.equal(isLoadedForVisit(failedB, 'B', 'k1'), true)
  assert.equal(isLoadedForVisit(failedB, 'B', 'k3'), false)
  assert.equal(isLoadedForVisit(failedB, 'A', 'k1'), false)
  assert.equal(isLoadedForVisit(null, 'B', 'k1'), false)
})

test('다시 쓸 정보가 있으면 첫 화면부터 불러오는 중이 아니다', () => {
  assert.deepEqual(getEventDetailViewState({ eventId: '123', loaded: null, reusableEventDetail: formDetail }), {
    eventDetail: formDetail,
    loading: false,
    error: null,
    errorStatus: null,
  })
})

test('/summary 응답에서 이벤트 정보를 꺼내고, 종료·없음·형식 오류를 구분한다', () => {
  assert.equal(readEventDetailResponse({ success: true, data: formDetail }), formDetail)

  assert.throws(
    () => readEventDetailResponse({ success: false, error: { errorCode: 'EVENT-410', errorMessage: '종료된 조회 페이지입니다.' } }),
    (err) => err.eventStatus === 'closed' && err.message === '종료된 조회 페이지입니다.',
  )

  assert.throws(
    () => readEventDetailResponse({ success: false, error: { errorCode: 'EVENT-404', errorMessage: '조회 페이지가 존재하지 않습니다.' } }),
    (err) => err.eventStatus === 'notFound' && err.message === '조회 페이지가 존재하지 않습니다.',
  )

  for (const response of [
    { success: false, error: { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' } },
    { success: true, data: { ...formDetail, eventType: 'SURVEY' } },
    { success: true, data: { ...formDetail, searchColumns: null } },
    // 성공이 아니거나 성공 여부·data 가 빠진 응답은 이벤트 정보가 들어 있어도 실패다
    { success: false, data: formDetail },
    formDetail,
    { data: formDetail },
    { success: 'true', data: formDetail },
    { success: true },
    null,
    '<html>502 Bad Gateway</html>',
  ]) {
    assert.throws(
      () => readEventDetailResponse(response),
      (err) => err.eventStatus === 'error' && /조회 페이지를 불러오지 못했습니다/.test(err.message),
    )
  }
})

test('classifySummaryError 는 HTTP 오류와 비즈니스 오류 코드를 전용 상태로 분류한다', () => {
  assert.equal(classifySummaryError({ eventStatus: 'closed' }), 'closed')
  assert.equal(classifySummaryError({ eventStatus: 'notFound' }), 'notFound')
  assert.equal(classifySummaryError({ response: { status: 400, data: { error: 'INVALID_PARAMETER' } } }), 'notFound')
  assert.equal(classifySummaryError({ response: { status: 404 } }), 'notFound')
  assert.equal(classifySummaryError({ response: { status: 410 } }), 'closed')
  assert.equal(
    classifySummaryError({ response: { status: 503, data: { error: { errorCode: 'MAINTENANCE' } } } }),
    'maintenance',
  )
  assert.equal(classifySummaryError({ response: { status: 503 } }), 'error')
  assert.equal(classifySummaryError({ response: { status: 500 } }), 'error')
  assert.equal(classifySummaryError(new Error('Network Error')), 'error')
})
