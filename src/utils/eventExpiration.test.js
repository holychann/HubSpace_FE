import { test } from 'node:test'
import assert from 'node:assert/strict'
import process from 'node:process'
import {
  formatMonthDay,
  getExpiration,
  getRemainingDays,
  isBeforeActiveUntil,
  parseLocalDate,
} from './eventExpiration.js'

const toParts = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()]

// 다른 시간대에서도 같은 결과인지 확인한다. node --test 는 파일마다 프로세스가 달라 다른 테스트 파일에 영향을 주지 않는다.
const withTimeZone = (timeZone, run) => {
  const previous = process.env.TZ
  process.env.TZ = timeZone
  try {
    run()
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
}

test('서버의 시간대 없는 시각에서 날짜만 읽어 그날 0시로 돌려준다', () => {
  assert.deepEqual(toParts(parseLocalDate('2027-01-13T01:30:00')), [2027, 1, 13, 0, 0])
  assert.deepEqual(toParts(parseLocalDate('2027-01-13T23:59:59.123456')), [2027, 1, 13, 0, 0])
  assert.deepEqual(toParts(parseLocalDate('2027-01-13 01:30:00')), [2027, 1, 13, 0, 0])
  assert.deepEqual(toParts(parseLocalDate('2028-02-29T00:00:00')), [2028, 2, 29, 0, 0])
})

test('시각 없는 날짜도 UTC 가 아니라 적힌 날짜 그대로 읽는다', () => {
  for (const timeZone of ['Asia/Seoul', 'America/Los_Angeles', 'Pacific/Kiritimati', 'UTC']) {
    withTimeZone(timeZone, () => {
      assert.deepEqual(toParts(parseLocalDate('2027-01-13')), [2027, 1, 13, 0, 0], timeZone)
      assert.deepEqual(toParts(parseLocalDate('2027-01-13T01:30:00')), [2027, 1, 13, 0, 0], timeZone)
    })
  }
})

test('날짜가 아니거나 달력에 없는 날은 null 이다', () => {
  for (const invalid of [
    null,
    undefined,
    '',
    '   ',
    'invalid',
    '2026-02-31',
    '2026-02-31T10:00:00',
    '2027-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-12-00',
    '2027-1-3',
    '2027.01.13',
    '2027-01-13abc',
    '20270113',
    20270113,
    new Date(2027, 0, 13),
    [2027, 1, 13],
    {},
  ]) {
    assert.equal(parseLocalDate(invalid), null, String(invalid))
  }
})

test('남은 일수는 시각과 관계없이 날짜 차이로 센다', () => {
  // 오늘 밤늦게 봐도, 종료 시각이 새벽이어도 30일이다.
  assert.equal(getRemainingDays('2027-01-13T01:30:00', new Date(2026, 11, 14, 23, 59, 59)), 30)
  assert.equal(getRemainingDays('2027-01-13T23:59:59', new Date(2026, 11, 14, 0, 0, 1)), 30)
  assert.equal(getRemainingDays('2026-12-22T09:00:00', new Date(2026, 11, 14, 12)), 8)
  assert.equal(getRemainingDays('2026-12-21T09:00:00', new Date(2026, 11, 14, 12)), 7)
  assert.equal(getRemainingDays('2026-12-15T00:00:00', new Date(2026, 11, 14, 23, 59)), 1)
})

test('당일은 0, 종료 예정일이 지났으면 음수다', () => {
  // 종료 시각 전이든 막 지났든 같은 날이면 0
  assert.equal(getRemainingDays('2026-12-14T18:00:00', new Date(2026, 11, 14, 9)), 0)
  assert.equal(getRemainingDays('2026-12-14T00:10:00', new Date(2026, 11, 14, 23, 50)), 0)
  // 자정 직전에 예정 시각을 넘겼는데 아직 종료 처리가 안 된 경우
  assert.equal(getRemainingDays('2026-12-13T23:30:00', new Date(2026, 11, 14, 0, 20)), -1)
  assert.equal(getRemainingDays('2026-12-04T09:00:00', new Date(2026, 11, 14, 9)), -10)
})

test('해와 달이 바뀌거나 서머타임이 끼어도 일수가 어긋나지 않는다', () => {
  assert.equal(getRemainingDays('2027-01-01T00:00:00', new Date(2026, 11, 31, 23, 59)), 1)
  assert.equal(getRemainingDays('2028-03-01T09:00:00', new Date(2028, 1, 28, 9)), 2)
  // 2027-03-14 02:00 에 시계를 한 시간 앞당기는 시간대. 그날은 23시간이다.
  withTimeZone('America/Los_Angeles', () => {
    assert.equal(getRemainingDays('2027-03-15T00:30:00', new Date(2027, 2, 13, 23, 30)), 2)
    assert.equal(getRemainingDays('2027-03-21T09:00:00', new Date(2027, 2, 13, 9)), 8)
    assert.equal(getRemainingDays('2027-03-20T09:00:00', new Date(2027, 2, 13, 9)), 7)
  })
})

test('날짜를 읽을 수 없으면 남은 일수도 null 이다', () => {
  for (const invalid of [null, undefined, '', 'invalid', '2026-02-31']) {
    assert.equal(getRemainingDays(invalid, new Date(2026, 11, 14)), null)
  }
})

test('자동 종료 예정일은 YYYY.MM.DD 로 보여주고 8일 이상 남으면 강조하지 않는다', () => {
  const now = new Date(2026, 11, 14, 15)
  assert.deepEqual(getExpiration('2027-01-13T01:30:00', now), { date: '2027.01.13', isSoon: false })
  assert.deepEqual(getExpiration('2026-12-22T01:30:00.123456', now), { date: '2026.12.22', isSoon: false })
  assert.deepEqual(getExpiration('2027-03-05', now), { date: '2027.03.05', isSoon: false })
})

test('7일 이하로 남았거나 당일이거나 막 지난 예정일은 강조한다', () => {
  const now = new Date(2026, 11, 14, 15)
  assert.deepEqual(getExpiration('2026-12-21T23:59:59', now), { date: '2026.12.21', isSoon: true })
  assert.deepEqual(getExpiration('2026-12-19T09:00:00', now), { date: '2026.12.19', isSoon: true })
  assert.deepEqual(getExpiration('2026-12-14T09:00:00', now), { date: '2026.12.14', isSoon: true })
  assert.deepEqual(getExpiration('2026-12-13T23:30:00', now), { date: '2026.12.13', isSoon: true })
})

test('예정일이 없거나 읽을 수 없으면 표시 정보를 만들지 않는다', () => {
  for (const invalid of [null, undefined, '', 'invalid', '2026-02-31', 0, {}]) {
    assert.equal(getExpiration(invalid, new Date(2026, 11, 14)), null)
  }
})

test('기준 시각을 주지 않으면 지금을 기준으로 한다', () => {
  const pad = (value) => String(value).padStart(2, '0')
  const toServerTime = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T12:00:00`

  const today = new Date()
  const inEightDays = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 8)
  assert.equal(getRemainingDays(toServerTime(today)), 0)
  assert.equal(getExpiration(toServerTime(today)).isSoon, true)
  assert.equal(getRemainingDays(toServerTime(inEightDays)), 8)
  assert.equal(getExpiration(toServerTime(inEightDays)).isSoon, false)
})

test('자동 종료 예정 시각이 남았는지는 날짜가 아니라 시각까지 비교한다', () => {
  const now = new Date(2026, 11, 25, 15, 0, 0)
  assert.equal(isBeforeActiveUntil('2027-01-13T01:30:00', now), true)
  assert.equal(isBeforeActiveUntil('2026-12-25T15:00:01.123456', now), true)
  assert.equal(isBeforeActiveUntil('2026-12-25T15:01', now), true)
  // 예정 시각과 같거나 지났으면 남지 않은 것이다(서버의 now < activeUntil 과 같다).
  assert.equal(isBeforeActiveUntil('2026-12-25T15:00:00', now), false)
  assert.equal(isBeforeActiveUntil('2026-12-25T09:00:00', now), false)
  assert.equal(isBeforeActiveUntil('2026-12-24T23:59:59', now), false)
  // 시각이 없으면 그날 0시로 본다.
  assert.equal(isBeforeActiveUntil('2026-12-26', now), true)
  assert.equal(isBeforeActiveUntil('2026-12-25', now), false)
  for (const invalid of [null, undefined, '', 'invalid', '2027-02-31T09:00:00']) {
    assert.equal(isBeforeActiveUntil(invalid, now), false, String(invalid))
  }
})

test('예정 시각 비교는 시간대 없는 시각을 기기 시각으로 읽는다', () => {
  for (const timeZone of ['Asia/Seoul', 'America/Los_Angeles', 'UTC']) {
    withTimeZone(timeZone, () => {
      const now = new Date(2026, 11, 25, 15, 0, 0)
      assert.equal(isBeforeActiveUntil('2026-12-25T15:00:01', now), true, timeZone)
      assert.equal(isBeforeActiveUntil('2026-12-25T14:59:59', now), false, timeZone)
    })
  }
})

test('안내 문장의 날짜는 앞의 0 과 연도 없이 M월 D일로 쓴다', () => {
  assert.equal(formatMonthDay('2027-01-13T01:30:00'), '1월 13일')
  assert.equal(formatMonthDay('2026-12-05'), '12월 5일')
  for (const invalid of [null, undefined, '', 'invalid', '2026-02-31']) {
    assert.equal(formatMonthDay(invalid), null, String(invalid))
  }
})
