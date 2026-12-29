// 시트 내용 반영의 결과를 상태로 가르고, 상태마다 카드와 상세정보에 보일 안내를 만든다.
// 문구는 sheetCopy.js 에 있다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { isResultUnknownError } from '../apis/requestTimeout.js'
import { getSubjectParticle } from './koreanParticle.js'
import { formatShortTime } from './serverTime.js'
import { SHEET_SYNC_COPY as COPY } from './sheetCopy.js'

// 결과를 모를 때 누른 때부터 버튼을 잠가 두는 시간. 응답이 끊겨도 서버는 반영을 계속하고 있을 수 있다.
export const SYNC_LOCK_MS = 120 * 1000

// 잠금이 풀릴 때까지 남은 시간. 기기 시계를 뒤로 돌려 누른 때가 앞날이 되면 오래 잠기지 않게 0 으로 본다.
export const getRemainingLockMs = (startedAt, now) => {
  const elapsed = now - startedAt
  return elapsed >= 0 && elapsed < SYNC_LOCK_MS ? SYNC_LOCK_MS - elapsed : 0
}

// 반영이 끝난 뒤 다시 반영하지 못하게 잠가 두는 시간. 서버도 같은 간격을 강제하므로(SHEET-429) 두 값은 함께 바꾼다.
export const SYNC_COOLDOWN_MS = 30 * 1000

// 위의 잠금이 풀릴 때까지 남은 시간. 기기 시계를 뒤로 돌려 끝나는 때가 멀어지면 오래 잠기지 않게 0 으로 본다.
// 잠그지 않았거나(cooldownUntil 이 없음) 지금 시각을 모르면 0 이다.
export const getRemainingCooldownMs = (cooldownUntil, now) => {
  const remaining = cooldownUntil - now
  return remaining > 0 && remaining <= SYNC_COOLDOWN_MS ? remaining : 0
}

// 서버가 알려 준 남은 초. 얼마나 남았는지 알 수 없으면 가장 길게 본다.
const toRetryAfterMs = (seconds) =>
  Number.isFinite(seconds)
    ? Math.min(Math.max(seconds * 1000, 1000), SYNC_COOLDOWN_MS)
    : SYNC_COOLDOWN_MS

/**
 * 목록과 상세의 답에 있는 남은 초(sheetSyncRetryAfterSeconds)를 잠금이 끝나는 때(ms)로 바꾼다.
 * 잠기지 않았거나(null) 이 값을 주지 않는 이전 서버면(undefined) null 이다.
 * 답을 받자마자 바꿔야 한다. 목록은 60초 동안 메모리에 남아, 초를 그대로 두면 화면에 돌아올 때마다 처음부터 다시 센다.
 */
export const toSheetSyncCooldownUntil = (retryAfterSeconds, now = Date.now()) =>
  Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
    ? now + toRetryAfterMs(retryAfterSeconds)
    : null

/** 안내나 버튼이 남은 시간을 적고 있는 잠금이 끝나는 때(ms). 적지 않는 상태면 null 이다. */
export const getCountdownEnd = ({ status, startedAt, cooldownUntil }) =>
  status === 'unchanged' ? startedAt + SYNC_LOCK_MS : (cooldownUntil ?? null)

/**
 * 화면이 남은 시간을 셀 때 쓰는 지금 시각. 잠금이 끝나는 때(endsAt)에서 남은 초를 올림한 만큼 뺀다.
 * 같은 초 안에서는 같은 값이어야 useSyncExternalStore 가 바뀌지 않은 것으로 본다.
 * 실제 시각을 앞서면 스토어가 아직 막는 동안 버튼이 먼저 켜져 눌러도 아무 일이 없으므로 앞서지 않게 하고,
 * 잠금이 시작하는 때와 끝나는 때는 실제 시각과 함께 지나 화면과 스토어의 판단이 어긋나지 않게 한다.
 */
export const getCountdownTime = (endsAt, now) =>
  endsAt === null ? null : endsAt - Math.ceil((endsAt - now) / 1000) * 1000

const STARTABLE_STATUSES = [
  'idle',
  'success',
  'warning',
  'failed',
  'conflict',
  'reenabled',
  'cooldown',
]

// 다시 고른 시트를 저장할 수 있는지. 반영 중이거나 결과를 모르는 동안에는 못 한다.
// 시트나 탭, 항목을 바꾸는 일이라 되풀이가 아니므로 반영이 끝난 뒤의 잠금은 보지 않는다.
// 안내를 닫을 수 있는지도 같다. 반영이 끝난 뒤의 잠금은 버튼이 스스로 알리므로 그동안에도 닫는다.
export const canStartSave = ({ status }) => STARTABLE_STATUSES.includes(status)

// '시트 내용 반영' 버튼을 켜 둘지. 반영이 끝난 뒤 잠긴 동안에도 끈다.
export const canStartSync = (state, now) =>
  canStartSave(state) && getRemainingCooldownMs(state.cooldownUntil, now) === 0

/**
 * 지금 '시트 내용 반영'을 잠그고 있는 때(ms). 상태의 잠금과 목록이나 상세가 준 잠금(cooldownUntil) 가운데 남아 있는 더 늦은 것이고,
 * 남은 것이 없으면 null 이다. 반영 중이거나 결과를 모르면 2분 잠금이 따로 있어 null 이다.
 * 화면이 그리는 중에도 부르므로 계산만 한다.
 */
export const getActiveCooldownUntil = (state, cooldownUntil, now) => {
  if (!canStartSave(state)) return null
  const remaining = getRemainingCooldownMs(state.cooldownUntil, now)
  if (getRemainingCooldownMs(cooldownUntil, now) > remaining) return cooldownUntil
  return remaining > 0 ? state.cooldownUntil : null
}

// 사유를 아는 실패. reason 은 SHEET_SYNC_COPY.failed 의 이름이다.
const KNOWN_FAILURES = new Map([
  ['SHEET-404-TAB', { reason: 'tabMissing', link: null }],
  ['SHEET-404', { reason: 'notFound', link: null }],
  ['SHEET-400-FILE', { reason: 'officeFile', link: null }],
  ['SHEET-400-LARGE', { reason: 'tooLarge', link: null }],
  ['GOOGLE-400', { reason: 'reconnect', link: 'googlePermission' }],
  ['GOOGLE-403', { reason: 'reconnect', link: 'googlePermission' }],
  ['GOOGLE-500', { reason: 'googleError', link: null }],
])

// 오류 본문은 { success: false, error: { errorCode, errorMessage } } 이거나 { errorCode, errorMessage } 다.
// retryAfterSeconds 는 SHEET-429 에만 있다.
const getServerError = (error) => {
  const data = error.response?.data
  const detail = data?.error ?? data
  return {
    code: detail?.errorCode,
    message: detail?.errorMessage || null,
    retryAfterSeconds: detail?.retryAfterSeconds,
  }
}

const isResultUnknown = (error) =>
  isResultUnknownError(error) ||
  error.response?.status >= 500 ||
  // sheetApi.js 의 isSheetResponseUnreadable 과 같다. sheetApi.js 는 브라우저 전역을 읽어 node --test 에서 불러올 수 없다.
  error.isSheetResponseUnreadable === true

// GOOGLE-400 과 GOOGLE-500 은 HTTP 502 로 온다. 결과를 아는 오류이므로 상태 코드보다 오류 코드를 먼저 본다.
const toErrorOutcome = (error) => {
  const { code, message, retryAfterSeconds } = getServerError(error)
  if (code === 'EVENT-409') return { status: 'conflict' }
  if (code === 'SHEET-429') {
    return { status: 'cooldown', retryAfterMs: toRetryAfterMs(retryAfterSeconds) }
  }
  if (KNOWN_FAILURES.has(code)) return { status: 'failed', ...KNOWN_FAILURES.get(code) }
  if (isResultUnknown(error)) return { status: 'unknown' }
  // 내용 오류(EVENT-400)와 처음 보는 4xx 는 서버의 문구를 쓰고, 문구가 없으면 사유를 적지 않는다.
  return { status: 'failed', message, link: null, isPageGone: code === 'EVENT-404' }
}

const formatCount = (count) => count.toLocaleString('ko-KR')

const nameRows = (rowNumbers) =>
  rowNumbers
    .slice(0, 2)
    .map((rowNumber) => `${rowNumber}행`)
    .join(', ')

const summarizeRows = (rowNumbers, count) =>
  count > 2 ? COPY.issues.manyRows(nameRows(rowNumbers), formatCount(count)) : nameRows(rowNumbers)

const getMissingText = ({ missingRowCount, missingColumns, missingRows }) => {
  const rowNumbers = missingRows.map(({ rowNumber }) => rowNumber)
  const rows = summarizeRows(rowNumbers, missingRowCount)
  const column = missingColumns.length === 1 ? missingColumns[0] : COPY.issues.mixedColumn
  return {
    text: COPY.issues.missing(rows, `${column}${getSubjectParticle(column)}`),
    strong: rows,
  }
}

const getDuplicateText = ({ duplicateGroupCount, duplicateGroups }) => {
  const [{ rowNumbers, rowCount }] = duplicateGroups
  const rows =
    duplicateGroupCount > 1
      ? COPY.issues.manyGroups(nameRows(rowNumbers), formatCount(duplicateGroupCount - 1))
      : summarizeRows(rowNumbers, rowCount)
  return { text: COPY.issues.duplicate(rows), strong: rows }
}

/**
 * 반영은 됐지만 조회할 수 없거나 겹치는 행의 안내. 없으면 빈 배열이다.
 * strong 은 text 의 맨 앞에서 굵게 보일 부분이다.
 */
export const getIssueTexts = (result) => [
  ...(result.missingRowCount > 0 ? [getMissingText(result)] : []),
  ...(result.duplicateGroupCount > 0 ? [getDuplicateText(result)] : []),
]

const isFilled = (list) => Array.isArray(list) && list.length > 0

// 확인할 행이 있다는데 어느 행인지 알 수 없는 답인지
const isIssueListMissing = ({
  missingRowCount,
  missingRows,
  duplicateGroupCount,
  duplicateGroups,
}) =>
  (missingRowCount > 0 && !isFilled(missingRows)) ||
  (duplicateGroupCount > 0 && !isFilled(duplicateGroups))

const toResultOutcome = (result) => {
  // 성공이라는 답인데 몇 명을 반영했는지, 어느 행을 확인해야 하는지 모른다.
  if (!Number.isFinite(result?.rowCount) || isIssueListMissing(result)) {
    return { status: 'unknown' }
  }

  const { rowCount, fileName, sheetTabName, sheetSyncedAt } = result
  const sheet = { count: rowCount, fileName, sheetTabName, sheetSyncedAt }
  // 배포가 겹치는 동안의 서버는 changed 를 주지 않는다. 그때는 바뀐 것으로 본다.
  const isSameContent = result.changed === false
  const issues = getIssueTexts(result)
  return issues.length > 0
    ? { status: 'warning', sheet, isSameContent, issues }
    : { status: 'success', sheet, isSameContent }
}

/** syncSheet 가 돌려준 반영 결과나 던진 오류를 success, warning, failed, conflict, cooldown, unknown 으로 가른다. */
export const toSyncOutcome = (resultOrError) => {
  if (resultOrError instanceof Error) return toErrorOutcome(resultOrError)
  try {
    return toResultOutcome(resultOrError)
  } catch {
    // 모양이 다른 성공 답이다. 반영은 됐을 수 있어 실패로 알리지 않는다. 던지면 스토어가 반영 중에 갇힌다.
    return { status: 'unknown' }
  }
}

// tabName 은 다시 고른 탭을 저장하다 실패했을 때만 있다.
const getFailureReason = ({ reason, message, tabName }, { sheetTabName }) => {
  if (reason === 'tabMissing') return COPY.failed.tabMissing(tabName ?? sheetTabName)
  return reason ? COPY.failed[reason] : message
}

// '40초', '1분 20초', '2분'. 기다리라면서 0초라고 적지 않게 올림하고 1초보다 작게 두지 않는다.
const formatRemaining = (ms) => {
  const total = Math.max(1, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return [minutes > 0 && `${minutes}분`, seconds > 0 && `${seconds}초`].filter(Boolean).join(' ')
}

const getRetryLine = (startedAt, now, isRelinking) => {
  const remaining = formatRemaining(getRemainingLockMs(startedAt, now))
  const { retryAfter } = isRelinking ? COPY.relinking : COPY.unchanged
  return { text: retryAfter(remaining), strong: `${remaining} 뒤` }
}

/** 반영이 끝난 뒤 잠긴 동안 '시트 내용 반영' 버튼에 적을 남은 시간('30초'). 잠겨 있지 않으면 null 이다. */
export const getCooldownText = ({ cooldownUntil }, now) => {
  const ms = getRemainingCooldownMs(cooldownUntil, now)
  return ms > 0 ? formatRemaining(ms) : null
}

const getResultContent = (state) => {
  const count = formatCount(state.sheet.count)
  return {
    tone: 'success',
    title: state.isSameContent ? COPY.sameContent.title : COPY.success(count),
    lines: [
      state.isSameContent && COPY.sameContent.description(count),
      state.isIssuesUnknown && COPY.issuesUnknown,
    ].filter(Boolean),
    issues: state.issues ? { title: COPY.issues.title, lines: state.issues } : null,
  }
}

const getNoticeContent = (state, event, now, isRelinking) => {
  switch (state.status) {
    case 'syncing':
      return { tone: 'progress', title: COPY.syncing.title, lines: [COPY.syncing.description] }
    case 'success':
    case 'warning':
      return getResultContent(state)
    case 'cooldown':
      return { tone: 'unknown', title: COPY.cooldown.title, lines: [] }
    case 'failed':
      return {
        tone: 'error',
        title: COPY.failed.title,
        lines: [
          getFailureReason(state, event),
          // 지워진 페이지는 신청자도 조회할 수 없다.
          !state.isPageGone && COPY.failed.stillServing(formatShortTime(event.sheetSyncedAt)),
        ].filter(Boolean),
        link: state.link,
      }
    case 'conflict':
      return {
        tone: 'error',
        title: COPY.conflict.title,
        lines: [COPY.conflict.description],
        link: 'refresh',
      }
    case 'unknown':
    case 'checking':
      return {
        tone: 'unknown',
        title: COPY.unknown.title,
        lines: [COPY.unknown.description, COPY.unknown.guide],
        link: state.status === 'checking' ? 'checking' : 'check',
      }
    case 'unchanged':
      return {
        tone: 'unknown',
        title: COPY.unchanged.title,
        lines: [COPY.unchanged.description, getRetryLine(state.startedAt, now, isRelinking)],
        link: 'check',
      }
    case 'reenabled':
      return {
        tone: 'unknown',
        title: isRelinking ? COPY.relinking.reenabledTitle : COPY.reenabled.title,
        lines: [
          COPY.reenabled.description(formatShortTime(event.sheetSyncedAt)),
          isRelinking ? COPY.relinking.reenabledGuide : COPY.reenabled.guide,
        ],
      }
    default:
      return null
  }
}

const toLine = (line) => (typeof line === 'string' ? { text: line, strong: null } : line)

/**
 * 상태에 맞는 안내. 보일 것이 없으면(idle) null 이다.
 * @param state sheetSyncStore 의 상태
 * @param event 지금 카드가 보여 주는 페이지. 탭 이름과 반영 시각을 쓴다
 * @param now   지금 시각(ms). 결과를 모를 때(unchanged)의 남은 시간을 셀 때만 쓴다
 * @param isRelinking 상세정보에서 다시 고르는 중인지. 그때는 '시트 내용 반영' 버튼이 없어 '저장'을 가리킨다
 * @returns {{
 *   tone: 'progress' | 'success' | 'error' | 'unknown',
 *   title: string,
 *   lines: { text: string, strong: string | null }[],
 *   issues: { title: string, lines: { text: string, strong: string }[] } | null,
 *   link: 'googlePermission' | 'refresh' | 'check' | 'checking' | null,
 *   canDismiss: boolean,
 * } | null} strong 은 text 의 맨 앞에서 굵게 보일 부분, issues 는 확인할 행의 안내다.
 *   link 의 checking 은 확인하는 중이라 누를 수 없는 표시다
 */
export const getSyncNotice = (state, event, now, isRelinking = false) => {
  const content = getNoticeContent(state, event, now, isRelinking)
  if (!content) return null

  return {
    issues: null,
    link: null,
    ...content,
    lines: content.lines.map(toLine),
    // 반영 중이거나 결과를 모르는 동안의 안내는 버튼이 꺼진 까닭을 알리므로 닫지 못한다.
    canDismiss: canStartSave(state),
  }
}

/**
 * 상태가 바뀔 때 화면 낭독기가 한 번 읽을 글. 초마다 다시 읽지 않도록 남은 시간은 넣지 않는다.
 * 실패는 보이는 안내를 role='alert' 로 바로 읽게 하므로 빈 글이다.
 */
export const getSyncAnnouncement = (state, event, isRelinking = false) => {
  if (state.status === 'checking') return COPY.unknown.checking

  const notice = getSyncNotice(state, event, undefined, isRelinking)
  if (!notice || notice.tone === 'error') return ''

  const { title, lines, issues } = notice
  // unchanged 는 둘째 줄에 남은 시간을 적으므로 뺀다.
  const steadyLines = state.status === 'unchanged' ? lines.slice(0, 1) : lines
  return [title, ...steadyLines, issues?.title, ...(issues?.lines ?? [])]
    .filter(Boolean)
    .map((line) => line.text ?? line)
    .join(' ')
}
