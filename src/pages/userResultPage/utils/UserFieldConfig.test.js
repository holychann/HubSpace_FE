import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatLookupDocumentTitle,
  formatResultDocumentTitle,
  getLookupDescription,
  getResultStatusScreen,
  getResultSuccessSubtitle,
  getUnavailableStatus,
  getUserFieldPlaceholder,
  processUserResult,
} from './UserFieldConfig.js'

const formEvent = { eventType: 'FORM', searchColumns: ['이름', '학번'] }
const fileEvent = { eventType: 'FILE', searchColumns: ['이름', '학번'] }

test('입력 안내 문구는 항목 이름 끝 글자의 받침에 맞춰 을·를을 고른다', () => {
  assert.equal(getUserFieldPlaceholder('이름'), '이름을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('학번'), '학번을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('이메일'), '이메일을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('전화번호'), '전화번호를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('학과'), '학과를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('연락처'), '연락처를 입력해주세요.')
  // 완성형 한글의 처음(가)과 끝(힣)
  assert.equal(getUserFieldPlaceholder('가'), '가를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('힣'), '힣을 입력해주세요.')
})

test('끝에 붙은 괄호 설명은 그대로 보여 주고 조사는 괄호 앞 글자에 맞춘다', () => {
  assert.equal(getUserFieldPlaceholder('전화번호(하이픈 제외)'), '전화번호(하이픈 제외)를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('이름 (한글)'), '이름 (한글)을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('생년월일(8자리)'), '생년월일(8자리)을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('학번（두 자리）'), '학번（두 자리）을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('연락처[필수] (숫자만)'), '연락처[필수] (숫자만)를 입력해주세요.')
  // 끝이 아닌 괄호는 조사에 영향을 주지 않는다
  assert.equal(getUserFieldPlaceholder('이름(한글) 표기'), '이름(한글) 표기를 입력해주세요.')
})

test('항목 이름 앞뒤 공백은 빼고, 자모가 풀린 한글도 받침을 구분한다', () => {
  assert.equal(getUserFieldPlaceholder('  이름 '), '이름을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('전화번호\n'), '전화번호를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('이름'.normalize('NFD')).normalize('NFC'), '이름을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('학과'.normalize('NFD')).normalize('NFC'), '학과를 입력해주세요.')
})

test('한글로 끝나지 않아 읽는 법을 알 수 없으면 을(를)로 둔다', () => {
  const columnNames = ['ID', 'E-mail', '항목1', '이름*', 'ㄱ', '(이름)', 'ID(아이디)', '']
  columnNames.forEach((columnName) => {
    assert.equal(getUserFieldPlaceholder(columnName), `${columnName}을(를) 입력해주세요.`)
  })
  assert.equal(getUserFieldPlaceholder(undefined), '을(를) 입력해주세요.')
  assert.equal(getUserFieldPlaceholder(null), '을(를) 입력해주세요.')
  assert.equal(getUserFieldPlaceholder(123), '123을(를) 입력해주세요.')
})

test('중첩된 괄호 설명도 짝을 맞춰 통째로 건너뛴다', () => {
  assert.equal(getUserFieldPlaceholder('이름(본명(한글))'), '이름(본명(한글))을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('이름[본명[필수]]'), '이름[본명[필수]]을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('전화번호 (숫자만[하이픈 제외])'), '전화번호 (숫자만[하이픈 제외])를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('학과（전공（부전공））'), '학과（전공（부전공））를 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('학과［전공［필수］］'), '학과［전공［필수］］를 입력해주세요.')
})

test('짝이 맞지 않는 괄호는 설명으로 보지 않는다', () => {
  // 닫지 않은 괄호: 조사가 바로 붙는 끝 글자를 따른다
  assert.equal(getUserFieldPlaceholder('이름(본명'), '이름(본명을 입력해주세요.')
  assert.equal(getUserFieldPlaceholder('이름(한글 표기'), '이름(한글 표기를 입력해주세요.')
  // 여는 괄호가 없거나 모양이 다르면 어디까지가 설명인지 알 수 없다
  const columnNames = ['이름)', '이름]', '이름(본명))', '이름(본명]', '이름((', '))', '(']
  columnNames.forEach((columnName) => {
    assert.equal(getUserFieldPlaceholder(columnName), `${columnName}을(를) 입력해주세요.`)
  })
})

test('아주 긴 항목 이름도 길이에 비례하는 시간 안에 처리한다', () => {
  const length = 100_000
  const spaces = ' '.repeat(length)
  const cases = [
    [spaces, '을(를)'],
    [`이름${spaces}!`, '을(를)'],
    [`이름${spaces}(한글)`, '을'],
    [`학과${'(a)'.repeat(length)}`, '를'],
    [`학과${'('.repeat(length)}${')'.repeat(length)}`, '를'],
    [`이름${')'.repeat(length)}`, '을(를)'],
  ]

  cases.forEach(([columnName, particle]) => {
    const startedAt = performance.now()
    const placeholder = getUserFieldPlaceholder(columnName)
    const elapsed = performance.now() - startedAt

    assert.ok(placeholder.endsWith(`${particle} 입력해주세요.`))
    // 선형이면 수 ms 이고, 제곱 시간이면 초 단위로 걸린다
    assert.ok(elapsed < 500, `${columnName.length}자 처리에 ${elapsed.toFixed(0)}ms`)
  })
})

test('이벤트 유형별 조회 화면 안내 문구를 구분한다', () => {
  assert.equal(getLookupDescription(formEvent), '신청할 때 입력한 정보로 접수 여부를 확인하세요.')
  assert.equal(getLookupDescription(fileEvent), '본인 정보를 입력해 등록된 내용을 확인하세요.')
})

test('이벤트 유형별 조회 성공 부제 문구를 구분한다', () => {
  assert.equal(getResultSuccessSubtitle(formEvent), '신청이 정상적으로 완료되었습니다.')
  assert.equal(getResultSuccessSubtitle(fileEvent), '명단에 등록된 정보를 확인했습니다.')
})

test('브라우저 탭 제목은 이벤트 제목과 접미사를 조합한다', () => {
  assert.equal(formatLookupDocumentTitle('여름 세미나 신청'), '여름 세미나 신청 - ListToFind')
  assert.equal(formatLookupDocumentTitle('여름 세미나 신청', '조회 결과'), '여름 세미나 신청 조회 결과 - ListToFind')
  assert.equal(formatLookupDocumentTitle('   '), 'ListToFind')
  assert.equal(formatLookupDocumentTitle(null, '조회 결과'), 'ListToFind')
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
  const unavailable = { contextKind: 'unavailable', loading: false, fetchError: null, userSearchResult: null }

  assert.equal(getResultStatusScreen({ ...unavailable, unavailableStatus: 'closed' }), 'closed')
  assert.equal(getResultStatusScreen({ ...unavailable, unavailableStatus: 'notFound' }), 'notFound')
  // 확정 직후에는 화면에 남아 있는 이전 조회 상태가 섞여 들어올 수 있다.
  assert.equal(
    getResultStatusScreen({
      ...unavailable,
      unavailableStatus: 'closed',
      loading: true,
      fetchError: 'error',
      userSearchResult: { userResultType: 'detail', userDetailInfo: {} },
    }),
    'closed',
  )
})

test('결과 화면이 보여 줄 상태 안내 화면을 진입 상태와 조회 결과로 정한다', () => {
  const ready = { contextKind: 'ready', loading: false, fetchError: null }

  assert.equal(getResultStatusScreen({ contextKind: 'missingEventId', loading: false }), 'notFound')
  assert.equal(getResultStatusScreen({ ...ready, fetchError: 'error', userSearchResult: null }), 'error')
  assert.equal(getResultStatusScreen({ ...ready, fetchError: 'maintenance', userSearchResult: null }), 'maintenance')
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: null }), 'error')
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'eventClosed' } }), 'closed')
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'eventNotFound' } }), 'notFound')
})

test('조회 중·조회 성공·일반 미조회·입력 화면 이동에서는 상태 안내 화면을 보여 주지 않는다', () => {
  const ready = { contextKind: 'ready', loading: false, fetchError: null }

  assert.equal(getResultStatusScreen({ ...ready, loading: true, userSearchResult: null }), null)
  // 다시 시도 직후에는 이전 오류 표시가 남아 있어도 조회 중 화면이 먼저다.
  assert.equal(getResultStatusScreen({ ...ready, loading: true, fetchError: 'error', userSearchResult: null }), null)
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'detail', userDetailInfo: {} } }), null)
  assert.equal(getResultStatusScreen({ ...ready, userSearchResult: { userResultType: 'notFound' } }), null)
  assert.equal(getResultStatusScreen({ contextKind: 'needsInput', loading: false }), null)
})

test('결과 화면 탭 제목은 상태 안내 화면에서 이벤트 제목 없이 ListToFind만 둔다', () => {
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', null), '여름 세미나 신청 조회 결과 - ListToFind')
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', 'closed'), 'ListToFind')
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', 'notFound'), 'ListToFind')
  assert.equal(formatResultDocumentTitle('여름 세미나 신청', 'error'), 'ListToFind')
  assert.equal(formatResultDocumentTitle(null, null), 'ListToFind')
})
