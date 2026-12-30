// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SYNC_COOLDOWN_MS,
  SYNC_LOCK_MS,
  canStartSave,
  canStartSync,
  getActiveCooldownUntil,
  getCooldownText,
  getCountdownEnd,
  getCountdownTime,
  getIssueTexts,
  getRemainingCooldownMs,
  getSyncAnnouncement,
  getSyncNotice,
  toSheetSyncCooldownUntil,
  toSyncOutcome,
} from './sheetSync.js'
import { OFFLINE_MESSAGE } from '../apis/requestTimeout.js'
import { SHEET_ROW_COPY } from './sheetCopy.js'

const SYNCED = {
  eventId: '812345678901234567',
  rowCount: 250,
  sheetSyncedAt: '2026-12-28T14:20:12',
  fileName: '2026-2 학생회비 납부 명단',
  sheetTabName: '납부 확인',
  missingRowCount: 0,
  missingColumns: [],
  missingRows: [],
  duplicateGroupCount: 0,
  duplicateGroups: [],
  changed: true,
}
const SHEET = {
  count: 250,
  fileName: '2026-2 학생회비 납부 명단',
  sheetTabName: '납부 확인',
  sheetSyncedAt: '2026-12-28T14:20:12',
}
// 서버처럼 행 번호와 묶음은 10개까지만 담고 전체 개수는 따로 준다.
const withMissing = (rowNumbers, columns = ['학번']) => ({
  ...SYNCED,
  missingRowCount: rowNumbers.length,
  missingColumns: columns,
  missingRows: rowNumbers.slice(0, 10).map((rowNumber) => ({ rowNumber, columns })),
})
const withDuplicates = (groups) => ({
  ...SYNCED,
  duplicateGroupCount: groups.length,
  duplicateGroups: groups
    .slice(0, 10)
    .map((rowNumbers) => ({ rowNumbers: rowNumbers.slice(0, 10), rowCount: rowNumbers.length })),
})
const MANY_ROWS = [17, 42, ...Array.from({ length: 34 }, (_, i) => 100 + i)]
const EVENT = { sheetTabName: '납부 확인', sheetSyncedAt: '2026-12-24T18:05:12' }
const STILL_SERVING = '신청자에게는 12.24 18:05에 반영한 명단이 그대로 조회돼요.'
const NOW = Date.parse('2026-12-28T14:20:00+09:00')

const axiosError = (response, message = 'Request failed') =>
  Object.assign(new Error(message), { isAxiosError: true, response })
const serverError = (status, errorCode, errorMessage = '서버 문구', extra = {}) =>
  axiosError(
    { status, data: { success: false, error: { errorCode, errorMessage, ...extra } } },
    errorMessage,
  )
const TOO_SOON_MESSAGE = '방금 반영했습니다. 30초가 지난 뒤에 다시 눌러 주세요.'
const tooSoonError = (extra) => serverError(429, 'SHEET-429', TOO_SOON_MESSAGE, extra)
// 반영이 끝난 뒤 ms 가 남은 잠금을 건 상태
const lockFor = (outcome, ms) => ({ ...outcome, cooldownUntil: NOW + ms })
const getTexts = (lines) => lines.map(({ text }) => text)

test('반영에_성공하면_카드에_쓸_값을_담는다', () => {
  assert.deepEqual(toSyncOutcome(SYNCED), {
    status: 'success',
    sheet: SHEET,
    isSameContent: false,
  })
})

test('바뀐_내용이_없다는_답이면_isSameContent_다', () => {
  assert.deepEqual(toSyncOutcome({ ...SYNCED, changed: false }), {
    status: 'success',
    sheet: SHEET,
    isSameContent: true,
  })
  const warning = toSyncOutcome({ ...withMissing([17]), changed: false })
  assert.deepEqual([warning.status, warning.isSameContent], ['warning', true])
})

// 배포가 겹치는 동안의 서버는 changed 를 주지 않는다.
test('changed_가_없는_답은_바뀐_것으로_본다', () => {
  for (const changed of [undefined, null, true]) {
    for (const result of [SYNCED, withMissing([17])]) {
      assert.equal(toSyncOutcome({ ...result, changed }).isSameContent, false, String(changed))
    }
  }
})

test('확인할_행이_있으면_warning_이다', () => {
  for (const result of [withMissing([17]), withDuplicates([[8, 31]])]) {
    const outcome = toSyncOutcome(result)
    assert.equal(outcome.status, 'warning')
    assert.deepEqual(outcome.sheet, SHEET)
    assert.deepEqual(outcome.issues, getIssueTexts(result))
  }
})

test('다른_반영이_먼저_끝났으면_conflict_다', () => {
  assert.deepEqual(toSyncOutcome(serverError(409, 'EVENT-409')), { status: 'conflict' })
})

test('SHEET_429_면_남은_초만큼_잠그는_cooldown_이다', () => {
  for (const [retryAfterSeconds, retryAfterMs] of [
    [12, 12_000],
    [1, 1000],
    [30, 30_000],
  ]) {
    assert.deepEqual(toSyncOutcome(tooSoonError({ retryAfterSeconds })), {
      status: 'cooldown',
      retryAfterMs,
    })
  }
})

test('남은_초가_없거나_30초를_넘으면_30초로_본다', () => {
  for (const extra of [
    {},
    { retryAfterSeconds: null },
    { retryAfterSeconds: '12' },
    { retryAfterSeconds: NaN },
    { retryAfterSeconds: 31 },
    { retryAfterSeconds: 3600 },
  ]) {
    const { status, retryAfterMs } = toSyncOutcome(tooSoonError(extra))
    assert.deepEqual([status, retryAfterMs], ['cooldown', 30_000], JSON.stringify(extra))
  }
  // 거절됐는데 0초라면 곧바로 다시 거절될 수 있어 1초는 잠근다.
  for (const retryAfterSeconds of [0, -5, 0.2]) {
    assert.equal(toSyncOutcome(tooSoonError({ retryAfterSeconds })).retryAfterMs, 1000)
  }
})

// Nginx 의 요청 수 제한이 준 429 다. 반영이 끝났다는 뜻이 아니다.
test('오류_코드가_없는_429_는_잠그지_않는_실패다', () => {
  for (const data of [undefined, '', '<html><h1>429 Too Many Requests</h1></html>']) {
    const outcome = toSyncOutcome(axiosError({ status: 429, data }))
    assert.deepEqual(outcome, { status: 'failed', message: null, link: null, isPageGone: false })
    assert.equal(canStartSync(outcome, NOW), true)
  }
})

test('구글_권한이_풀어야_할_일이면_링크를_함께_알린다', () => {
  // GOOGLE-400 은 HTTP 502 로 온다. 상태 코드보다 오류 코드를 먼저 봐야 한다.
  for (const [status, code] of [
    [502, 'GOOGLE-400'],
    [403, 'GOOGLE-403'],
  ]) {
    const outcome = toSyncOutcome(serverError(status, code))
    assert.equal(outcome.status, 'failed', code)
    assert.equal(outcome.link, 'googlePermission', code)
    const notice = getSyncNotice(outcome, EVENT, NOW)
    assert.equal(notice.link, 'googlePermission')
    assert.deepEqual(getTexts(notice.lines), [
      'Google 연결이 끊겨 시트를 읽지 못했어요.',
      STILL_SERVING,
    ])
  }
})

test('실패_안내는_사유_한_문장과_그대로_조회된다는_문장까지다', () => {
  const content = '1행(헤더): 3번째 열의 이름이 비어 있습니다.'
  const cases = [
    [404, 'SHEET-404-TAB', '시트에서 ‘납부 확인’ 탭을 찾을 수 없어요.'],
    [
      404,
      'SHEET-404',
      '시트를 열 수 없어요. 시트가 삭제됐거나 이 Google 계정으로 볼 수 없게 됐어요.',
    ],
    [400, 'SHEET-400-FILE', '엑셀 파일은 연결할 수 없어요.'],
    [400, 'SHEET-400-LARGE', '시트가 너무 커서 읽을 수 없어요. (10MB 초과)'],
    // HTTP 502 로 온다.
    [502, 'GOOGLE-500', 'Google에서 시트를 읽어 오지 못했어요.'],
    [400, 'EVENT-400', content, content],
  ]
  for (const [status, code, reason, serverMessage] of cases) {
    const outcome = toSyncOutcome(serverError(status, code, serverMessage))
    assert.equal(outcome.status, 'failed', code)
    assert.deepEqual(
      getSyncNotice(outcome, EVENT, NOW),
      {
        tone: 'error',
        title: '시트 내용을 반영하지 못했어요',
        lines: [
          { text: reason, strong: null },
          { text: STILL_SERVING, strong: null },
        ],
        issues: null,
        link: null,
        canDismiss: true,
      },
      code,
    )
  }
})

test('표에_없는_4xx_는_서버_문구만_쓰고_없으면_사유를_적지_않는다', () => {
  const cases = [
    [serverError(403, 'EVENT-403', '권한이 없습니다.'), ['권한이 없습니다.', STILL_SERVING]],
    [serverError(400, 'SOMETHING-NEW', '새 문구'), ['새 문구', STILL_SERVING]],
    [
      axiosError({ status: 404, data: { errorCode: 'X', errorMessage: '전역 문구' } }),
      ['전역 문구', STILL_SERVING],
    ],
    // axios 의 영어 문구를 쓰지 않는다.
    [axiosError({ status: 413, data: '<html></html>' }), [STILL_SERVING]],
    [serverError(400, 'EVENT-400', ''), [STILL_SERVING]],
    [serverError(400, 'EVENT-400', null), [STILL_SERVING]],
    [axiosError({ status: 429 }), [STILL_SERVING]],
  ]
  for (const [error, texts] of cases) {
    const outcome = toSyncOutcome(error)
    assert.equal(outcome.status, 'failed')
    assert.deepEqual(getTexts(getSyncNotice(outcome, EVENT, NOW).lines), texts)
  }
})

test('보내지_못한_요청은_사유_없는_실패다', () => {
  // createApiClient 는 다시 로그인해야 하거나 보내지 않은 요청을 axios 오류가 아닌 Error 로 던진다.
  const outcome = toSyncOutcome(new Error('로그인이 필요합니다.'))
  assert.equal(outcome.status, 'failed')
  assert.deepEqual(getTexts(getSyncNotice(outcome, EVENT, NOW).lines), [STILL_SERVING])
})

test('응답이_없으면_결과를_모른다', () => {
  const timeout = Object.assign(new Error('늦어지고 있습니다.'), {
    isAxiosError: true,
    code: 'ECONNABORTED',
  })
  const network = Object.assign(new Error('Network Error'), {
    isAxiosError: true,
    code: 'ERR_NETWORK',
  })
  for (const error of [timeout, network]) {
    assert.deepEqual(toSyncOutcome(error), { status: 'unknown' })
  }
})

test('보낼_때_이미_오프라인이었으면_연결을_확인하라는_실패다', () => {
  const offline = Object.assign(new Error('Network Error'), {
    isAxiosError: true,
    code: 'ERR_NETWORK',
    config: { _sentOffline: true, _failedAfterMs: 10 },
  })
  const outcome = toSyncOutcome(offline)
  assert.equal(outcome.status, 'failed')
  const notice = getSyncNotice(outcome, EVENT, NOW)
  assert.deepEqual(getTexts(notice.lines), [OFFLINE_MESSAGE, STILL_SERVING])
  assert.equal(notice.link, null)
})

test('요청_수_제한_429_는_서버의_문구를_보이는_실패다', () => {
  // SHEET-429 만 잠근다.
  const message = '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.'
  const outcome = toSyncOutcome(serverError(429, 'RATE_LIMITED', message))
  assert.equal(outcome.status, 'failed')
  assert.deepEqual(getTexts(getSyncNotice(outcome, EVENT, NOW).lines), [message, STILL_SERVING])
})

test('504_면_결과를_모른다', () => {
  const error = axiosError({ status: 504, data: '<html></html>' })
  assert.deepEqual(toSyncOutcome(error), { status: 'unknown' })
})

test('저장하지_못한_500_도_결과를_모르는_것으로_다룬다', () => {
  assert.deepEqual(toSyncOutcome(serverError(500, 'COMMON-500')), { status: 'unknown' })
})

test('success_가_없는_500_이면_결과를_모른다', () => {
  const data = { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' }
  assert.deepEqual(toSyncOutcome(axiosError({ status: 500, data })), { status: 'unknown' })
})

test('읽지_못한_2xx_답이면_결과를_모른다', () => {
  const unreadable = Object.assign(new Error('뜻밖의 답'), { isSheetResponseUnreadable: true })
  assert.deepEqual(toSyncOutcome(unreadable), { status: 'unknown' })
  // 성공이라는데 결과가 비어 있어도 몇 명을 반영했는지 모른다.
  for (const result of [null, undefined, {}]) {
    assert.deepEqual(toSyncOutcome(result), { status: 'unknown' })
  }
})

test('개수는_있는데_목록이_비면_결과를_모르는_것으로_본다', () => {
  // 반영은 됐다. 실패로 알리지도, 던져서 반영 중에 갇히지도 않아야 한다.
  for (const list of [[], undefined, null, {}, '17행']) {
    const results = [
      { ...withMissing([17]), missingRows: list },
      { ...withDuplicates([[8, 31]]), duplicateGroups: list },
      // 한쪽만 멀쩡해도 어느 행인지 다 알리지 못한다.
      { ...withDuplicates([[8, 31]]), missingRowCount: 1, missingRows: list },
    ]
    for (const result of results) {
      assert.deepEqual(toSyncOutcome(result), { status: 'unknown' }, JSON.stringify(list))
    }
  }
})

test('모양이_다른_답에도_던지지_않는다', () => {
  for (const result of [
    { ...withMissing([17]), missingRows: [null] },
    { ...withMissing([17]), missingColumns: undefined },
    { ...withMissing([17]), missingColumns: [null] },
    { ...withDuplicates([[8, 31]]), duplicateGroups: [null] },
    { ...withDuplicates([[8, 31]]), duplicateGroups: [{}] },
  ]) {
    assert.deepEqual(toSyncOutcome(result), { status: 'unknown' }, JSON.stringify(result))
  }
})

test('지워진_페이지에는_그대로_조회된다는_문장을_붙이지_않는다', () => {
  const getLines = (error) => getTexts(getSyncNotice(toSyncOutcome(error), EVENT, NOW).lines)
  const message = '조회 페이지가 존재하지 않습니다.'
  assert.deepEqual(getLines(serverError(404, 'EVENT-404', message)), [message])
  // 다른 거절은 명단이 그대로 있다.
  assert.deepEqual(getLines(serverError(403, 'EVENT-403', '권한이 없습니다.')), [
    '권한이 없습니다.',
    STILL_SERVING,
  ])
})

test('아는_오류_코드가_없는_5xx_면_결과를_모른다', () => {
  for (const status of [502, 503]) {
    const error = axiosError({ status, data: '<html>Bad Gateway</html>' })
    assert.deepEqual(toSyncOutcome(error), { status: 'unknown' }, String(status))
  }
})

test('빈_행은_번호를_적고_셋부터는_앞의_둘과_개수만_적는다', () => {
  const cases = [
    [[17], '17행은 학번이 비어 있어 조회할 수 없어요.', '17행'],
    [[17, 42], '17행, 42행은 학번이 비어 있어 조회할 수 없어요.', '17행, 42행'],
    [
      [17, 42, 51],
      '17행, 42행 등 3개 행은 학번이 비어 있어 조회할 수 없어요.',
      '17행, 42행 등 3개 행',
    ],
    [
      MANY_ROWS,
      '17행, 42행 등 36개 행은 학번이 비어 있어 조회할 수 없어요.',
      '17행, 42행 등 36개 행',
    ],
  ]
  for (const [rowNumbers, text, strong] of cases) {
    assert.deepEqual(getIssueTexts(withMissing(rowNumbers)), [{ text, strong }])
  }
  const tooMany = { ...withMissing(MANY_ROWS), missingRowCount: 1234 }
  assert.equal(getIssueTexts(tooMany)[0].strong, '17행, 42행 등 1,234개 행')
})

test('비어_있는_항목이_여러_가지면_조회_항목이라고_적는다', () => {
  const [{ text }] = getIssueTexts(withMissing([17, 42], ['이름', '학번']))
  assert.equal(text, '17행, 42행은 조회 항목이 비어 있어 조회할 수 없어요.')
})

test('항목_이름의_받침에_맞는_조사를_붙인다', () => {
  const [{ text }] = getIssueTexts(withMissing([17], ['전화번호']))
  assert.equal(text, '17행은 전화번호가 비어 있어 조회할 수 없어요.')
})

test('조회_정보가_같은_행을_적는다', () => {
  const others = [15, 21, 27, 33, 46].map((rowNumber) => [rowNumber, rowNumber + 50])
  const cases = [
    [[[8, 31]], '8행, 31행은 조회 정보가 서로 같아요.', '8행, 31행'],
    [[[8, 31, 40, 52]], '8행, 31행 등 4개 행은 조회 정보가 서로 같아요.', '8행, 31행 등 4개 행'],
    [[[8, 31], ...others], '8행, 31행 외 5곳은 조회 정보가 서로 같아요.', '8행, 31행 외 5곳'],
    // 묶음이 여럿이면 첫 묶음의 행이 많아도 앞의 두 행만 적는다.
    [
      [
        [8, 31, 40],
        [15, 77],
      ],
      '8행, 31행 외 1곳은 조회 정보가 서로 같아요.',
      '8행, 31행 외 1곳',
    ],
  ]
  for (const [groups, text, strong] of cases) {
    assert.deepEqual(getIssueTexts(withDuplicates(groups)), [{ text, strong }])
  }
})

test('열한_행_이상_겹치면_전체_행_수를_적는다', () => {
  const result = withDuplicates([[8, 31, ...Array.from({ length: 13 }, (_, i) => 40 + i)]])
  assert.equal(result.duplicateGroups[0].rowNumbers.length, 10)
  assert.deepEqual(getIssueTexts(result), [
    {
      text: '8행, 31행 등 15개 행은 조회 정보가 서로 같아요.',
      strong: '8행, 31행 등 15개 행',
    },
  ])
})

test('빈_행과_겹친_행이_함께_있으면_차례로_적고_없으면_비운다', () => {
  const result = { ...withDuplicates([[8, 31]]), ...pickMissing(withMissing([17, 42])) }
  assert.deepEqual(getTexts(getIssueTexts(result)), [
    '17행, 42행은 학번이 비어 있어 조회할 수 없어요.',
    '8행, 31행은 조회 정보가 서로 같아요.',
  ])
  assert.deepEqual(getIssueTexts(SYNCED), [])
})
const pickMissing = ({ missingRowCount, missingColumns, missingRows }) => ({
  missingRowCount,
  missingColumns,
  missingRows,
})

test('반영하지_않았으면_안내가_없다', () => {
  assert.equal(getSyncNotice({ status: 'idle' }, EVENT, NOW), null)
})

test('반영_중에는_지금_명단이_조회된다고_알린다', () => {
  assert.deepEqual(getSyncNotice({ status: 'syncing', startedAt: NOW }, EVENT, NOW), {
    tone: 'progress',
    title: '시트 내용을 반영하고 있어요',
    lines: [{ text: '끝날 때까지 신청자에게는 지금 명단이 조회돼요.', strong: null }],
    issues: null,
    link: null,
    canDismiss: false,
  })
})

test('성공하면_반영한_인원을_알리고_확인할_행은_따로_묶는다', () => {
  assert.deepEqual(getSyncNotice(toSyncOutcome(SYNCED), EVENT, NOW), {
    tone: 'success',
    title: '250명 반영했어요',
    lines: [],
    issues: null,
    link: null,
    canDismiss: true,
  })
  const large = toSyncOutcome({ ...withMissing([17, 42]), rowCount: 29998 })
  const notice = getSyncNotice(large, EVENT, NOW)
  assert.equal(notice.tone, 'success')
  assert.equal(notice.title, '29,998명 반영했어요')
  assert.deepEqual(notice.issues, {
    title: '확인할 행이 있어요',
    lines: [{ text: '17행, 42행은 학번이 비어 있어 조회할 수 없어요.', strong: '17행, 42행' }],
  })
})

test('시각이_바뀌어_성공이면_확인할_행은_모른다고_알린다', () => {
  const state = { status: 'success', sheet: SHEET, isIssuesUnknown: true }
  const { tone, title, lines } = getSyncNotice(state, EVENT, NOW)
  assert.deepEqual([tone, title], ['success', '250명 반영했어요'])
  assert.deepEqual(getTexts(lines), ['확인할 행이 있는지는 다시 반영하면 볼 수 있어요.'])
})

// 남은 시간은 버튼에 적는다. 안내는 버튼이 꺼진 까닭을 설명하지 않으므로 잠긴 동안에도 닫을 수 있다.
test('성공_뒤_잠긴_동안의_안내는_결과만_알리고_닫을_수_있다', () => {
  assert.deepEqual(getSyncNotice(lockFor(toSyncOutcome(SYNCED), 30_000), EVENT, NOW), {
    tone: 'success',
    title: '250명 반영했어요',
    lines: [],
    issues: null,
    link: null,
    canDismiss: true,
  })
  for (const result of [
    SYNCED,
    withMissing([17]),
    { ...SYNCED, changed: false },
    { ...withDuplicates([[8, 31]]), changed: false },
  ]) {
    const outcome = toSyncOutcome(result)
    const unlocked = getSyncNotice(outcome, EVENT, NOW)
    for (const ms of [30_000, 12_000, 1, 0, -1]) {
      assert.deepEqual(getSyncNotice(lockFor(outcome, ms), EVENT, NOW), unlocked, `${ms}ms`)
    }
  }
})

test('잠긴_동안_버튼에_남은_초를_올림해_적고_끝나면_적지_않는다', () => {
  const cases = [
    [30_000, '다시 반영 (30초)'],
    [29_001, '다시 반영 (30초)'],
    [29_000, '다시 반영 (29초)'],
    [5000, '다시 반영 (5초)'],
    [1000, '다시 반영 (1초)'],
    // 끝나기 직전까지는 0초라고 적지 않는다.
    [1, '다시 반영 (1초)'],
  ]
  for (const [ms, text] of cases) {
    // 안내를 닫았거나(idle) 서버가 거절했어도(cooldown) 같다.
    for (const status of ['idle', 'success', 'warning', 'failed', 'conflict', 'cooldown']) {
      const state = lockFor({ status }, ms)
      assert.equal(SHEET_ROW_COPY.syncCooldown(getCooldownText(state, NOW)), text, status)
      assert.equal(canStartSync(state, NOW), false, status)
    }
  }
  for (const ms of [0, -1]) {
    const state = lockFor(toSyncOutcome(SYNCED), ms)
    assert.deepEqual([getCooldownText(state, NOW), canStartSync(state, NOW)], [null, true])
  }
})

test('잠그지_않았거나_2분_잠금이면_버튼에_남은_초를_적지_않는다', () => {
  for (const state of [
    { status: 'idle' },
    toSyncOutcome(SYNCED),
    { status: 'syncing', startedAt: NOW },
    { status: 'unknown', startedAt: NOW },
    { status: 'checking', startedAt: NOW },
    { status: 'unchanged', startedAt: NOW },
    { status: 'reenabled' },
  ]) {
    assert.equal(getCooldownText(state, NOW), null, state.status)
  }
})

test('서버가_준_남은_초를_받은_때를_기준으로_끝나는_때로_바꾼다', () => {
  for (const [seconds, until] of [
    [24, NOW + 24_000],
    [1, NOW + 1000],
    [30, NOW + 30_000],
    // 약속보다 큰 값을 받아도 30초보다 오래 잠그지 않는다.
    [31, NOW + 30_000],
  ]) {
    assert.equal(toSheetSyncCooldownUntil(seconds, NOW), until, String(seconds))
  }
  // null 은 잠기지 않은 페이지, undefined 는 이 값을 주지 않는 이전 서버다.
  for (const seconds of [null, undefined, 0, -1, NaN, Infinity, '24', {}]) {
    assert.equal(toSheetSyncCooldownUntil(seconds, NOW), null, String(seconds))
  }
})

test('스토어의_잠금과_목록이_준_잠금_가운데_남아_있는_더_늦은_것을_쓴다', () => {
  const [early, late] = [NOW + 5000, NOW + 24_000]
  const cases = [
    [undefined, late, late],
    [late, undefined, late],
    [early, late, late],
    [late, early, late],
    [late, late, late],
    // 끝났거나 기기 시계를 뒤로 돌려 30초보다 멀어진 것은 보지 않는다.
    [NOW, early, early],
    [early, NOW - 1, early],
    [NOW + 31_000, early, early],
    [early, NOW + 31_000, early],
    [undefined, null, null],
    [NOW - 1, NOW, null],
    [undefined, NOW + 31_000, null],
  ]
  for (const [stored, given, expected] of cases) {
    const label = `${stored} ${given}`
    for (const status of ['idle', 'success', 'warning', 'failed', 'conflict', 'cooldown']) {
      const state = { status, cooldownUntil: stored }
      assert.equal(getActiveCooldownUntil(state, given, NOW), expected, `${status} ${label}`)
      assert.deepEqual(state, { status, cooldownUntil: stored })
    }
    // 2분 잠금이 따로 있다.
    for (const status of ['syncing', 'unknown', 'checking', 'unchanged']) {
      const state = { status, startedAt: NOW, cooldownUntil: stored }
      assert.equal(getActiveCooldownUntil(state, given, NOW), null, `${status} ${label}`)
    }
  }
})

test('바뀐_내용이_없으면_그대로라고_알리고_확인할_행은_지금처럼_묶는다', () => {
  const same = toSyncOutcome({ ...SYNCED, changed: false })
  assert.deepEqual(getSyncNotice(same, EVENT, NOW), {
    tone: 'success',
    title: '시트에 바뀐 내용이 없어요',
    lines: [{ text: '명단은 250명 그대로예요.', strong: null }],
    issues: null,
    link: null,
    canDismiss: true,
  })

  const result = { ...withMissing([17, 42]), rowCount: 29998, changed: false }
  const locked = getSyncNotice(lockFor(toSyncOutcome(result), 30_000), EVENT, NOW)
  assert.equal(locked.title, '시트에 바뀐 내용이 없어요')
  assert.deepEqual(locked.lines, [{ text: '명단은 29,998명 그대로예요.', strong: null }])
  assert.deepEqual(locked.issues, {
    title: '확인할 행이 있어요',
    lines: [{ text: '17행, 42행은 학번이 비어 있어 조회할 수 없어요.', strong: '17행, 42행' }],
  })
})

test('서버가_거절했으면_방금_반영했다고만_알리고_남은_초는_버튼에_적는다', () => {
  const outcome = toSyncOutcome(tooSoonError({ retryAfterSeconds: 12 }))
  const state = lockFor(outcome, outcome.retryAfterMs)
  assert.deepEqual(getSyncNotice(state, EVENT, NOW), {
    tone: 'unknown',
    title: '방금 반영했어요',
    lines: [],
    issues: null,
    link: null,
    canDismiss: true,
  })
  assert.equal(getCooldownText(state, NOW), '12초')
})

test('다른_반영이_먼저_끝났으면_최신_정보를_불러오게_한다', () => {
  assert.deepEqual(getSyncNotice({ status: 'conflict' }, EVENT, NOW), {
    tone: 'error',
    title: '다른 반영이 먼저 끝났어요',
    lines: [{ text: '신청자에게는 먼저 끝난 반영의 명단이 조회돼요.', strong: null }],
    issues: null,
    link: 'refresh',
    canDismiss: true,
  })
})

test('결과를_모르면_반영_시각을_확인하게_하고_닫지_못하게_한다', () => {
  const getNotice = (status) => getSyncNotice({ status, startedAt: NOW }, EVENT, NOW)
  const unknown = getNotice('unknown')
  assert.deepEqual(unknown, {
    tone: 'unknown',
    title: '반영됐는지 아직 확인하지 못했어요',
    lines: [
      { text: '응답이 끊겼지만 반영은 계속되고 있을 수 있어요.', strong: null },
      { text: '다시 누르기 전에 반영 시각이 바뀌었는지 확인해주세요.', strong: null },
    ],
    issues: null,
    link: 'check',
    canDismiss: false,
  })
  assert.deepEqual(getNotice('checking'), { ...unknown, link: 'checking' })
})

test('시각이_그대로면_다시_누를_수_있을_때까지_남은_시간을_알린다', () => {
  const getNoticeAfter = (ms) =>
    getSyncNotice({ status: 'unchanged', startedAt: NOW - ms }, EVENT, NOW)
  assert.deepEqual(getNoticeAfter(80 * 1000), {
    tone: 'unknown',
    title: '아직 반영 시각이 바뀌지 않았어요',
    lines: [
      { text: '반영이 계속되고 있을 수 있어요.', strong: null },
      {
        text: '40초 뒤부터 ‘시트 내용 반영’을 다시 누를 수 있어요.',
        strong: '40초 뒤',
      },
    ],
    issues: null,
    link: 'check',
    canDismiss: false,
  })
  const cases = [
    [40 * 1000, '1분 20초 뒤'],
    [60 * 1000, '1분 뒤'],
    [60 * 1000 + 1, '1분 뒤'],
    [61 * 1000, '59초 뒤'],
    [0, '2분 뒤'],
    [SYNC_LOCK_MS - 1, '1초 뒤'],
    // 한 번 더 읽기 시작하기 전의 짧은 틈에도 0초라고 적지 않는다.
    [SYNC_LOCK_MS, '1초 뒤'],
  ]
  for (const [ms, strong] of cases) {
    assert.equal(getNoticeAfter(ms).lines[1].strong, strong, `${ms}ms`)
    assert.ok(getNoticeAfter(ms).lines[1].text.startsWith(`${strong}부터`))
  }
})

test('2분이_지나면_다시_반영할_수_있다고_알린다', () => {
  assert.deepEqual(getSyncNotice({ status: 'reenabled' }, EVENT, NOW), {
    tone: 'unknown',
    title: '이제 다시 반영할 수 있어요',
    lines: [
      { text: '2분이 지나도 반영 시각이 12.24 18:05 그대로예요.', strong: null },
      { text: '‘시트 내용 반영’을 다시 눌러주세요.', strong: null },
    ],
    issues: null,
    link: null,
    canDismiss: true,
  })
})

// 그때 화면에 있는 버튼은 '시트 내용 반영'이 아니라 '저장'이다.
test('다시_고르는_중에는_다시_저장할_수_있을_때를_알린다', () => {
  const unchanged = { status: 'unchanged', startedAt: NOW - 1000 }
  assert.deepEqual(getSyncNotice(unchanged, EVENT, NOW, true), {
    ...getSyncNotice(unchanged, EVENT, NOW),
    lines: [
      { text: '반영이 계속되고 있을 수 있어요.', strong: null },
      { text: '1분 59초 뒤부터 다시 저장할 수 있어요.', strong: '1분 59초 뒤' },
    ],
  })

  const reenabled = { status: 'reenabled' }
  assert.deepEqual(getSyncNotice(reenabled, EVENT, NOW, true), {
    ...getSyncNotice(reenabled, EVENT, NOW),
    title: '이제 다시 저장할 수 있어요',
    lines: [
      { text: '2분이 지나도 반영 시각이 12.24 18:05 그대로예요.', strong: null },
      { text: '‘저장’을 다시 눌러주세요.', strong: null },
    ],
  })
  assert.equal(
    getSyncAnnouncement(reenabled, EVENT, true),
    '이제 다시 저장할 수 있어요 2분이 지나도 반영 시각이 12.24 18:05 그대로예요. ‘저장’을 다시 눌러주세요.',
  )

  // 버튼을 가리키지 않는 안내는 같다.
  for (const state of [
    { status: 'syncing' },
    { status: 'unknown' },
    { status: 'conflict' },
    toSyncOutcome(serverError(404, 'SHEET-404')),
  ]) {
    assert.deepEqual(
      getSyncNotice(state, EVENT, NOW, true),
      getSyncNotice(state, EVENT, NOW),
      state.status,
    )
  }
})

test('낭독기에는_제목과_본문과_확인할_행을_한_번에_알린다', () => {
  const getAnnouncement = (state) => getSyncAnnouncement(state, EVENT)
  assert.equal(
    getAnnouncement(
      toSyncOutcome({ ...withDuplicates([[8, 31]]), ...pickMissing(withMissing([17])) }),
    ),
    '250명 반영했어요 확인할 행이 있어요 17행은 학번이 비어 있어 조회할 수 없어요. 8행, 31행은 조회 정보가 서로 같아요.',
  )
  assert.equal(
    getAnnouncement({ status: 'syncing', startedAt: NOW }),
    '시트 내용을 반영하고 있어요 끝날 때까지 신청자에게는 지금 명단이 조회돼요.',
  )
  // 확인을 누른 것도 알린다. 읽지 못해 앞 안내로 돌아가면 그 안내를 다시 알린다.
  assert.equal(getAnnouncement({ status: 'checking', startedAt: NOW }), '확인하는 중')
})

test('낭독기에_알리는_글에는_초마다_바뀌는_남은_시간을_넣지_않는다', () => {
  assert.equal(
    getSyncAnnouncement({ status: 'unchanged', startedAt: NOW }, EVENT),
    '아직 반영 시각이 바뀌지 않았어요 반영이 계속되고 있을 수 있어요.',
  )
})

test('낭독기에_알리는_글에는_잠금의_남은_시간도_넣지_않는다', () => {
  const tooSoon = toSyncOutcome(tooSoonError({ retryAfterSeconds: 12 }))
  const cases = [
    [toSyncOutcome(SYNCED), '250명 반영했어요'],
    [
      toSyncOutcome(withMissing([17])),
      '250명 반영했어요 확인할 행이 있어요 17행은 학번이 비어 있어 조회할 수 없어요.',
    ],
    [
      toSyncOutcome({ ...SYNCED, changed: false }),
      '시트에 바뀐 내용이 없어요 명단은 250명 그대로예요.',
    ],
    [tooSoon, '방금 반영했어요'],
  ]
  for (const [outcome, text] of cases) {
    for (const isRelinking of [false, true]) {
      const announcement = getSyncAnnouncement(lockFor(outcome, 12_000), EVENT, isRelinking)
      assert.equal(announcement, text)
      assert.doesNotMatch(announcement, /초 뒤/)
    }
    // 잠금이 풀릴 때 글이 바뀌면 낭독기가 같은 결과를 다시 읽는다.
    assert.equal(getSyncAnnouncement(outcome, EVENT), text)
  }
})

test('실패는_보이는_안내를_바로_읽으므로_따로_알리지_않는다', () => {
  for (const state of [
    { status: 'idle' },
    { status: 'conflict' },
    toSyncOutcome(serverError(404, 'SHEET-404')),
  ]) {
    assert.equal(getSyncAnnouncement(state, EVENT), '', state.status)
  }
})

test('결과를_모르는_동안과_반영_중에는_버튼을_끈다', () => {
  for (const status of ['idle', 'success', 'warning', 'failed', 'conflict', 'reenabled']) {
    assert.equal(canStartSync({ status }, NOW), true, status)
    assert.equal(canStartSave({ status }), true, status)
  }
  for (const status of ['syncing', 'unknown', 'checking', 'unchanged']) {
    assert.equal(canStartSync({ status }, NOW), false, status)
    assert.equal(canStartSave({ status }), false, status)
  }
})

test('잠긴_동안에는_반영은_못_하고_저장은_한다', () => {
  for (const status of ['success', 'warning', 'cooldown']) {
    const state = { status, cooldownUntil: NOW + 1 }
    assert.equal(canStartSync(state, NOW), false, status)
    assert.equal(canStartSave(state), true, status)
    // 끝나는 때가 되면 반영도 한다.
    assert.equal(canStartSync(state, NOW + 1), true, status)
  }
})

// 기기 시계를 뒤로 돌리면 잠금이 끝나는 때가 멀어진다. 그만큼 오래 잠그지 않는다.
test('끝나는_때가_30초보다_멀면_잠그지_않는다', () => {
  assert.equal(SYNC_COOLDOWN_MS, 30_000)
  const cases = [
    [NOW + 31_000, 0],
    [NOW + 30_001, 0],
    [NOW + 30_000, 30_000],
    [NOW + 1, 1],
    [NOW, 0],
    [NOW - 1000, 0],
    [undefined, 0],
  ]
  for (const [cooldownUntil, remaining] of cases) {
    assert.equal(getRemainingCooldownMs(cooldownUntil, NOW), remaining, String(cooldownUntil))
  }
  assert.equal(canStartSync({ status: 'success', cooldownUntil: NOW + 31_000 }, NOW), true)
})

test('남은_시간을_적는_상태에서만_잠금이_끝나는_때를_준다', () => {
  assert.equal(getCountdownEnd({ status: 'unchanged', startedAt: NOW }), NOW + SYNC_LOCK_MS)
  for (const status of ['idle', 'success', 'warning', 'cooldown']) {
    assert.equal(getCountdownEnd({ status, cooldownUntil: NOW + 5000 }), NOW + 5000, status)
  }
  // 그 밖에는 매초 다시 그리지 않는다.
  for (const state of [
    { status: 'idle' },
    { status: 'syncing', startedAt: NOW },
    { status: 'unknown', startedAt: NOW },
    { status: 'success', sheet: SHEET },
  ]) {
    assert.equal(getCountdownEnd(state), null, state.status)
  }
  assert.equal(getCountdownTime(null, NOW), null)
})

// 시각이 실제보다 앞서면 스토어가 아직 막는 동안 버튼이 먼저 켜지고, 늦으면 풀린 뒤에도 꺼져 있다.
test('화면이_세는_시각으로_정한_안내와_버튼은_실제_시각으로_정한_것과_늘_같다', () => {
  const cases = [
    [lockFor(toSyncOutcome(SYNCED), 30_000), 30_000],
    [lockFor(toSyncOutcome({ ...SYNCED, changed: false }), 30_000), 30_000],
    [lockFor({ status: 'cooldown' }, 12_000), 12_000],
    // 서버가 정수가 아닌 초를 주어도 같다.
    [lockFor({ status: 'cooldown' }, 1500), 1500],
    // 안내를 닫았거나 화면을 열 때부터 잠긴 것
    [lockFor({ status: 'idle' }, 24_000), 24_000],
    [{ status: 'unchanged', startedAt: NOW }, SYNC_LOCK_MS],
  ]
  for (const [state, lockMs] of cases) {
    const endsAt = getCountdownEnd(state)
    // 시작하기 전(시계가 뒤로 간 기기)부터 끝난 뒤까지. 초의 경계 앞뒤를 1ms 씩 본다.
    for (let second = -2000; second <= lockMs + 2000; second += 500) {
      for (const ms of [second - 1, second, second + 1]) {
        const now = NOW + ms
        const time = getCountdownTime(endsAt, now)
        const label = `${state.status} ${ms}ms`
        assert.ok(time <= now && now - time < 1000, label)
        assert.equal(canStartSync(state, time), canStartSync(state, now), label)
        assert.equal(getCooldownText(state, time), getCooldownText(state, now), label)
        assert.deepEqual(getSyncNotice(state, EVENT, time), getSyncNotice(state, EVENT, now), label)
      }
    }
  }
})

test('화면이_세는_시각은_같은_초_안에서는_바뀌지_않는다', () => {
  const getTimeAfter = (ms) => getCountdownTime(NOW + 30_000, NOW + ms)
  assert.deepEqual([0, 1, 999].map(getTimeAfter), [NOW, NOW, NOW])
  assert.deepEqual([1000, 1999].map(getTimeAfter), [NOW + 1000, NOW + 1000])
  assert.equal(getTimeAfter(29_999), NOW + 29_000)
  assert.equal(getTimeAfter(30_000), NOW + 30_000)
})
