import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDate, getCloseSummaryItems, getEventMetaItems, makeSearchUrl, toSafeHttpUrl } from './formatStrings.js'

test('생성일은 YYYY.MM.DD 형식으로 포맷한다', () => {
  assert.equal(formatDate('2026-07-04T09:00:00.000Z'), '2026.07.04')
  assert.equal(formatDate(''), '')
  assert.equal(formatDate(null), '')
})

test('읽을 수 없는 생성일은 빈 문자열로 둔다', () => {
  assert.equal(formatDate('invalid'), '')
  assert.equal(formatDate(undefined), '')
})

// 서버의 생성일은 시간대 없는 LocalDateTime 이고 소수 초가 붙을 수 있다. 적힌 날짜가 그대로 나와야 한다.
test('시간대 없는 서버 시각은 적힌 날짜 그대로 읽는다', () => {
  assert.equal(formatDate('2026-12-14T00:00:00'), '2026.12.14')
  assert.equal(formatDate('2026-12-14T23:59:59'), '2026.12.14')
  assert.equal(formatDate('2026-12-14T01:30:00.123'), '2026.12.14')
  assert.equal(formatDate('2026-12-14T01:30:00.123456789'), '2026.12.14')
})

// 기준일 2026-12-14. 생성일은 서버처럼 시간대 없는 시각이다.
const NOW = new Date(2026, 11, 14, 15)
const fileEvent = {
  id: '1',
  eventType: 'FILE',
  isActive: true,
  createdAt: '2026-12-14T01:30:00',
  count: 248,
  viewCount: 94,
  activeUntil: '2027-01-13T01:30:00',
}
const formEvent = {
  id: '2',
  eventType: 'FORM',
  isActive: true,
  createdAt: '2026-11-19T09:00:00',
  count: 128,
  viewCount: 86,
  activeUntil: '2026-12-19T09:00:00',
}
const texts = (event, now = NOW) => getEventMetaItems(event, now).map((item) => item.text)
const findItem = (event, key, now = NOW) => getEventMetaItems(event, now).find((item) => item.key === key)

test('카드 메타 줄은 인원·조회 수·만료 예정일 3개를 이 순서로 보여준다', () => {
  assert.deepEqual(getEventMetaItems(fileEvent, NOW), [
    { key: 'count', text: '명단 248명', isSoon: false },
    { key: 'view', text: '조회 94회', isSoon: false },
    { key: 'expires', text: '2027.01.13 만료', isSoon: false },
  ])
  assert.deepEqual(texts(formEvent), ['응답 128건', '조회 86회', '2026.12.19 만료'])
})

test('생성일은 있어도 카드 메타 줄에 넣지 않는다', () => {
  for (const event of [fileEvent, formEvent]) {
    assert.equal(findItem(event, 'created'), undefined)
    assert.ok(texts(event).every((text) => !text.includes('생성')))
  }
})

test('FILE 은 명단 N명, FORM 은 응답 N건으로 보여준다', () => {
  assert.equal(findItem(fileEvent, 'count').text, '명단 248명')
  assert.equal(findItem(formEvent, 'count').text, '응답 128건')
})

test('인원이 0이어도 그대로 보여주고 천 단위로 끊는다', () => {
  assert.equal(findItem({ ...fileEvent, count: 0 }, 'count').text, '명단 0명')
  assert.equal(findItem({ ...formEvent, count: 0 }, 'count').text, '응답 0건')
  assert.equal(findItem({ ...fileEvent, count: 1032 }, 'count').text, '명단 1,032명')
  assert.equal(findItem({ ...formEvent, count: 12345 }, 'count').text, '응답 12,345건')
})

test('인원이 숫자가 아니면 그 항목만 뺀다', () => {
  for (const count of [undefined, null, '248', NaN, Infinity, {}]) {
    assert.deepEqual(texts({ ...fileEvent, count }), ['조회 94회', '2027.01.13 만료'], String(count))
  }
  const withoutCount = { ...formEvent }
  delete withoutCount.count
  assert.equal(findItem(withoutCount, 'count'), undefined)
})

test('조회 수는 천 단위로 끊고 숫자가 없으면 0회로 둔다', () => {
  assert.equal(findItem({ ...fileEvent, viewCount: 12345 }, 'view').text, '조회 12,345회')
  assert.equal(findItem({ ...fileEvent, viewCount: 0 }, 'view').text, '조회 0회')
  for (const viewCount of [undefined, null, '94', NaN]) {
    assert.equal(findItem({ ...fileEvent, viewCount }, 'view').text, '조회 0회', String(viewCount))
  }
})

test('만료 예정일은 날짜만 보여주고 D-day 는 붙이지 않는다', () => {
  const cases = [
    ['2027-01-13T01:30:00', '2027.01.13 만료'],
    ['2026-12-19T09:00:00', '2026.12.19 만료'],
    // 당일과 예정 시각을 막 넘긴 날도 날짜 그대로다.
    ['2026-12-14T09:00:00', '2026.12.14 만료'],
    ['2026-12-13T23:30:00', '2026.12.13 만료'],
  ]
  for (const [activeUntil, expected] of cases) {
    const text = findItem({ ...fileEvent, activeUntil }, 'expires').text
    assert.equal(text, expected)
    assert.doesNotMatch(text, /D[-+]|오늘|곧/)
  }
})

test('만료 예정일은 7일 이하로 남았을 때만 강조한다', () => {
  const isSoon = (activeUntil) => findItem({ ...fileEvent, activeUntil }, 'expires').isSoon
  assert.equal(isSoon('2027-01-13T01:30:00'), false)
  assert.equal(isSoon('2026-12-22T00:00:00'), false)
  assert.equal(isSoon('2026-12-21T23:59:59'), true)
  assert.equal(isSoon('2026-12-19T09:00:00'), true)
  assert.equal(isSoon('2026-12-14T09:00:00'), true)
  assert.equal(isSoon('2026-12-13T23:30:00'), true)
  // 다른 항목은 강조하지 않는다.
  assert.deepEqual(
    getEventMetaItems(formEvent, NOW).filter((item) => item.isSoon).map((item) => item.key),
    ['expires'],
  )
})

test('진행 중이 아니거나 예정일을 읽을 수 없으면 만료 예정일을 뺀다', () => {
  for (const isActive of [false, undefined, null, 'true']) {
    assert.equal(findItem({ ...fileEvent, isActive }, 'expires'), undefined, String(isActive))
  }
  for (const activeUntil of [null, undefined, '', 'invalid', '2026-02-31']) {
    assert.deepEqual(texts({ ...fileEvent, activeUntil }), ['명단 248명', '조회 94회'], String(activeUntil))
  }
})

test('인원·예정일이 없는 예전 응답도 조회 수는 보여준다', () => {
  assert.deepEqual(texts({ id: '3', eventType: 'FORM', isActive: true, createdAt: '2026-07-14T09:00:00', viewCount: 128 }), [
    '조회 128회',
  ])
})

test('조회용 링크는 이벤트 ID 를 인코딩해 만든다', () => {
  assert.equal(makeSearchUrl('12345'), 'https://listtofind.com/search?eventId=12345')
  assert.equal(makeSearchUrl('event with space'), 'https://listtofind.com/search?eventId=event%20with%20space')
  assert.equal(makeSearchUrl(''), '')
  assert.equal(makeSearchUrl(null), '')
})

test('http/https 링크만 새 탭 열기 주소로 허용한다', () => {
  assert.equal(
    toSafeHttpUrl('https://listtofind.com/search?eventId=12345'),
    'https://listtofind.com/search?eventId=12345',
  )
  assert.equal(
    toSafeHttpUrl('  https://docs.google.com/forms/d/abc123/edit  '),
    'https://docs.google.com/forms/d/abc123/edit',
  )
  assert.equal(
    toSafeHttpUrl('http://localhost:5173/search?eventId=preview-form-001'),
    'http://localhost:5173/search?eventId=preview-form-001',
  )
})

test('안전하지 않거나 잘못된 주소는 새 탭 링크로 쓰지 않는다', () => {
  for (const invalid of [
    '',
    '   ',
    null,
    undefined,
    123,
    '/search?eventId=1',
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'mailto:test@example.com',
    'not-a-url',
  ]) {
    assert.equal(toSafeHttpUrl(invalid), null)
  }
})

test('종료 확인 요약은 복구할 수 있는 기한이 남아 있으면 그 날짜를 알린다', () => {
  assert.deepEqual(getCloseSummaryItems('2027-01-13T01:30:00', NOW), [
    { label: '조회 링크', value: '바로 닫힘' },
    { label: '복구 기한', value: '1월 13일까지' },
  ])
  // 종료 당일이어도 예정 시각 전이면 복구할 수 있다.
  assert.deepEqual(getCloseSummaryItems('2026-12-14T18:00:00', NOW)[1], { label: '복구 기한', value: '12월 14일까지' })
})

test('자동 종료 예정일이 없거나 지났으면 종료 확인 요약에서 복구를 말하지 않는다', () => {
  for (const activeUntil of [null, undefined, '', 'invalid', '2026-12-13T23:30:00', '2026-12-14T09:00:00']) {
    assert.deepEqual(
      getCloseSummaryItems(activeUntil, NOW),
      [{ label: '조회 링크', value: '바로 닫힘' }],
      String(activeUntil),
    )
  }
})
