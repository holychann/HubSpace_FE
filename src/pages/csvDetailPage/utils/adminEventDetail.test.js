import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getSettingTexts, toAdminEventDetail } from './adminEventDetail.js'

// 기준일 2026-12-14. 서버 시각은 시간대가 없다.
const NOW = new Date(2026, 11, 14, 15)

const fileData = {
  id: '735412345678901234',
  eventTitle: '장학금 선발 결과',
  isActive: true,
  eventType: 'FILE',
  searchColumns: ['이름', '학번'],
  displayColumns: ['합격 여부'],
  searchPlaceholders: { 학번: '예) 2024123456' },
  createdAt: '2026-12-14T01:30:00',
  count: 1032,
  viewCount: 12345,
  fileName: '2026 1학기 장학금 선발 결과.xlsx',
  answers: [],
  activeUntil: '2027-01-13T01:30:00',
}
const formData = {
  id: '735412345678901235',
  eventTitle: '겨울 세미나 신청',
  isActive: true,
  eventType: 'FORM',
  searchColumns: ['이름', '학번'],
  displayColumns: null,
  createdAt: '2026-11-19T09:00:00.123456',
  count: 128,
  viewCount: 86,
  formUrl: 'https://docs.google.com/forms/d/abc/edit',
  closedAt: null,
  activeUntil: '2026-12-19T09:00:00',
}
const respond = (data) => ({ success: true, data })

test('FILE 상세 응답에서 화면이 쓰는 값만 꺼낸다', () => {
  assert.deepEqual(toAdminEventDetail(respond(fileData)), {
    id: '735412345678901234',
    eventTitle: '장학금 선발 결과',
    eventType: 'FILE',
    isActive: true,
    createdAt: '2026-12-14T01:30:00',
    count: 1032,
    viewCount: 12345,
    searchColumns: ['이름', '학번'],
    displayColumns: ['합격 여부'],
    searchPlaceholders: { 학번: '예) 2024123456' },
    fileName: '2026 1학기 장학금 선발 결과.xlsx',
    formUrl: null,
    activeUntil: '2027-01-13T01:30:00',
    sheetSpreadsheetId: null,
    sheetTabId: null,
    sheetTabName: null,
    sheetSyncedAt: null,
    sheetSyncCooldownUntil: null,
  })
})

test('입력 예시가 없으면 빈 객체로 둔다', () => {
  // undefined 는 입력 예시를 주지 않는 이전 서버다.
  for (const searchPlaceholders of [{}, undefined]) {
    const detail = toAdminEventDetail(respond({ ...fileData, searchPlaceholders }))
    assert.deepEqual(detail.searchPlaceholders, {}, String(searchPlaceholders))
  }
})

test('시트로 만든 페이지는 네 필드를 그대로 돌려주고, 없으면 sheetSpreadsheetId 가 null 이다', () => {
  // 첫 탭의 sheetId 는 0 이다.
  const sheet = {
    sheetSpreadsheetId: 'spreadsheet-1',
    sheetTabId: 0,
    sheetTabName: '납부 확인',
    sheetSyncedAt: '2026-12-24T18:05:12',
  }
  const detail = toAdminEventDetail(respond({ ...fileData, ...sheet }))
  for (const [field, value] of Object.entries(sheet)) assert.equal(detail[field], value)

  assert.equal(toAdminEventDetail(respond(fileData)).sheetSpreadsheetId, null)
  assert.equal(toAdminEventDetail(respond(formData)).sheetSpreadsheetId, null)
})

test('반영이 잠긴 남은 초는 답을 받은 때를 기준으로 끝나는 때로 바꾼다', () => {
  const receivedAt = NOW.getTime()
  const getCooldownUntil = (sheetSyncRetryAfterSeconds) =>
    toAdminEventDetail(respond({ ...fileData, sheetSyncRetryAfterSeconds }), receivedAt)
      .sheetSyncCooldownUntil
  assert.equal(getCooldownUntil(24), receivedAt + 24_000)
  // null 은 잠기지 않은 페이지, undefined 는 이 값을 주지 않는 이전 서버다.
  for (const seconds of [null, undefined, 0]) {
    assert.equal(getCooldownUntil(seconds), null, String(seconds))
  }

  // 시각을 넘기지 않으면 지금부터 센다.
  const before = Date.now()
  const { sheetSyncCooldownUntil } = toAdminEventDetail(
    respond({ ...fileData, sheetSyncRetryAfterSeconds: 10 }),
  )
  assert.ok(sheetSyncCooldownUntil >= before + 10_000)
  assert.ok(sheetSyncCooldownUntil <= Date.now() + 10_000)
})

test('FORM 상세 응답은 폼 주소를 담고 표시 항목이 없으면 빈 배열로 둔다', () => {
  const detail = toAdminEventDetail(respond(formData))
  assert.equal(detail.eventType, 'FORM')
  assert.equal(detail.formUrl, 'https://docs.google.com/forms/d/abc/edit')
  assert.equal(detail.fileName, null)
  assert.deepEqual(detail.displayColumns, [])
})

test('생성일이 없으면 null, 조회 수가 숫자가 아니면 0 으로 둔다', () => {
  for (const viewCount of [undefined, null, '94', NaN, Infinity]) {
    assert.equal(toAdminEventDetail(respond({ ...formData, viewCount })).viewCount, 0, String(viewCount))
  }
  assert.equal(toAdminEventDetail(respond({ ...formData, createdAt: undefined })).createdAt, null)
  assert.equal(toAdminEventDetail(respond({ ...formData, activeUntil: undefined })).activeUntil, null)
})

test('HTTP 200 으로 온 실패와 형식이 다른 응답은 오류로 바꾼다', () => {
  assert.throws(
    () =>
      toAdminEventDetail({
        success: false,
        error: { errorCode: 'EVENT_NOT_FOUND', errorMessage: '이벤트를 찾을 수 없습니다.' },
      }),
    /이벤트를 찾을 수 없습니다/,
  )
  for (const res of [
    undefined,
    null,
    {},
    { success: false },
    { success: true },
    { success: true, data: null },
    respond({ ...formData, searchColumns: null }),
  ]) {
    assert.throws(() => toAdminEventDetail(res), /페이지 정보를 불러오지 못했습니다/)
  }
})

test('FILE 은 명단을 N개 행, FORM 은 응답을 N건으로 보여준다', () => {
  assert.deepEqual(getSettingTexts(toAdminEventDetail(respond(fileData)), NOW), {
    createdDate: '2026.12.14',
    count: '1,032개 행',
    viewCount: '12,345회',
    expiration: { date: '2027.01.13', isSoon: false },
  })
  assert.deepEqual(getSettingTexts(toAdminEventDetail(respond(formData)), NOW), {
    createdDate: '2026.11.19',
    count: '128건',
    viewCount: '86회',
    expiration: { date: '2026.12.19', isSoon: true },
  })
})

test('인원이 0이면 그대로, 숫자가 아니면 FILE 은 0개 행·FORM 은 숨김으로 둔다', () => {
  assert.equal(getSettingTexts({ ...fileData, count: 0 }, NOW).count, '0개 행')
  assert.equal(getSettingTexts({ ...formData, count: 0 }, NOW).count, '0건')
  for (const count of [undefined, null, '128', NaN, Infinity]) {
    assert.equal(getSettingTexts({ ...fileData, count }, NOW).count, '0개 행', String(count))
    assert.equal(getSettingTexts({ ...formData, count }, NOW).count, null, String(count))
  }
})

test('생성일·자동 종료 예정일을 읽을 수 없으면 null 로 두어 행을 숨긴다', () => {
  for (const value of [null, undefined, '', 'invalid']) {
    const texts = getSettingTexts({ ...formData, createdAt: value, activeUntil: value }, NOW)
    assert.equal(texts.createdDate, null, String(value))
    assert.equal(texts.expiration, null, String(value))
  }
})
