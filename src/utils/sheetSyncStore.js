// 페이지마다 시트 내용 반영이 어디까지 됐는지. 상세정보에서 시트를 다시 골라 저장하는 것도 서버가 시트를 읽어 반영하므로 함께 다룬다.
// 최대 65초가 걸려 그사이 화면을 나갔다 돌아올 수 있으므로 화면 밖에 둔다.
// 안내와 반영이 끝난 뒤의 30초 잠금은 메모리에만 두고, 누른 시각만 브라우저에 적는다(sheetSyncLock.js).
// 30초 잠금은 서버가 기준이라, 새로 연 화면은 목록과 상세가 준 남은 시간(sheetSyncCooldownUntil)으로 처음부터 잠그고,
// 그 뒤에 다른 기기가 반영했으면 눌렀을 때 서버의 거절(SHEET-429)로 잠근다.
// 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { updateCachedSheetSync } from './eventListCache.js'
import {
  SYNC_COOLDOWN_MS,
  canStartSave,
  canStartSync,
  getActiveCooldownUntil,
  getRemainingCooldownMs,
  getRemainingLockMs,
  toSyncOutcome,
} from './sheetSync.js'
import { clearSyncLock, readSyncLock, writeSyncLock } from './sheetSyncLock.js'

// 반영한 적이 없을 때도 늘 같은 객체를 돌려줘야 useSyncExternalStore 가 바뀌지 않은 것으로 본다.
const IDLE = { status: 'idle' }

// 상세 조회의 답에서 카드가 보여 주는 값만 꺼낸다. 반영 시각이 없으면 바뀌었는지 견줄 수 없어 읽지 못한 것으로 본다.
// 결과를 모르던 것이 다시 고른 시트의 저장이면 연결도 바뀌었으므로 시트와 탭의 ID 도 꺼낸다.
const toSheet = ({
  count,
  fileName,
  sheetSpreadsheetId,
  sheetTabId,
  sheetTabName,
  sheetSyncedAt,
}) =>
  sheetSyncedAt
    ? { count, fileName, sheetSpreadsheetId, sheetTabId, sheetTabName, sheetSyncedAt }
    : null

// 답을 받은 뒤 반영을 잠가 둘 시간. 실패와 409 뒤에는 고치고 바로 다시 누를 수 있게 잠그지 않는다.
const getCooldownMs = ({ status, retryAfterMs }) => {
  if (status === 'cooldown') return retryAfterMs
  return status === 'success' || status === 'warning' ? SYNC_COOLDOWN_MS : 0
}

/**
 * @param getSessionId 지금 로그인 세션의 id 를 돌려주는 함수
 * @param syncSheet  페이지 id 를 받아 반영하고 결과를 돌려주는 함수(sheetApi.js)
 * @param relinkSheet 페이지 id 와 고른 시트, 탭, 항목을 받아 저장하고 같은 모양의 결과를 돌려주는 함수(sheetApi.js)
 * @param fetchEvent 페이지 id 를 받아 상세를 읽는 함수. toSheet 가 꺼내는 값이 있어야 한다
 * @param storage    누른 시각을 적을 저장소. 쓸 수 없으면 없어도 된다
 * @param now        지금 시각(ms)
 * @param setTimer   (할 일, ms) 를 받아 그 뒤에 부르는 함수
 */
export const createSheetSyncStore = ({
  getSessionId,
  syncSheet,
  relinkSheet,
  fetchEvent,
  storage,
  now = Date.now,
  setTimer = setTimeout,
}) => {
  const listeners = new Set()
  const readListeners = new Set()
  // states 는 페이지 id → 상태, timers 는 페이지 id → 마지막으로 건 타이머다. 앞서 건 타이머는 끝나도 아무 일도 하지 않는다.
  let session = null

  // 로그아웃하거나 계정이 바뀌면 새로 시작한다. 앞 세션의 안내가 보이지 않고, 앞 세션에서 건 타이머와 기다리던 답은
  // 이 값이 달라진 것을 보고 그만둔다. 세션 id 는 로그인할 때마다 새로 만들어 앞 세션으로 돌아가는 일은 없다.
  const getSession = () => {
    const id = getSessionId()
    if (!session || session.id !== id) session = { id, states: new Map(), timers: new Map() }
    return session
  }

  const setState = (eventId, state) => {
    getSession().states.set(eventId, state)
    listeners.forEach((listener) => listener())
  }

  // ms 뒤에 task 를 부른다. 그사이 같은 페이지에 새로 걸거나 취소했으면(timers.delete) 부르지 않는다.
  const schedule = (eventId, task, ms) => {
    const timer = {}
    getSession().timers.set(eventId, timer)
    setTimer(() => {
      if (getSession().timers.get(eventId) === timer) task(eventId)
    }, ms)
  }

  // 잠금이 풀리는 때에 반영 시각을 한 번 더 읽는다.
  const scheduleCheck = (eventId, startedAt) =>
    schedule(eventId, check, getRemainingLockMs(startedAt, now()))

  const getState = (eventId) => {
    const { states } = getSession()
    if (!states.has(eventId)) {
      // 새로 연 화면이다. 결과를 모르는 채 누른 지 2분이 지나지 않았으면 이어서 잠근다.
      const lock = readSyncLock(storage, eventId, now())
      states.set(eventId, lock ? { status: 'unknown', ...lock } : IDLE)
      if (lock) scheduleCheck(eventId, lock.startedAt)
    }
    return states.get(eventId)
  }

  // 상태에 cooldownUntil 까지의 잠금을 더하고 그때 풀리게 한다. 이미 더 늦게까지 잠겼거나 지난 때면 상태를 그대로 돌려준다.
  const withCooldown = (eventId, state, cooldownUntil) => {
    const until = getActiveCooldownUntil(state, cooldownUntil, now())
    if (until === null || until === state.cooldownUntil) return state
    schedule(eventId, endCooldown, until - now())
    return { ...state, cooldownUntil: until }
  }

  // 목록이나 상세가 준 잠금을 적는다. 반영 중이거나 결과를 모르면 2분 잠금과 그 타이머를 그대로 둔다.
  const seedCooldown = (eventId, cooldownUntil) => {
    const state = getState(eventId)
    const lockedState = withCooldown(eventId, state, cooldownUntil)
    if (lockedState !== state) setState(eventId, lockedState)
  }

  // 받은 답을 보여 주고 cooldownUntil 까지 반영을 잠근다. 새 명단이 저장됐으면(sheet) 대시보드의 카드도 맞춘다.
  const finish = (eventId, outcome, cooldownUntil) => {
    if (outcome.sheet) updateCachedSheetSync(eventId, outcome.sheet)
    setState(eventId, withCooldown(eventId, outcome, cooldownUntil))
  }

  const waitForResult = (eventId, status, lock) => {
    setState(eventId, { status, ...lock })
    scheduleCheck(eventId, lock.startedAt)
  }

  // 반영이 끝난 뒤의 잠금을 푼다. 성공 안내는 남기고, 잠금만 알리던 안내는 치운다.
  const endCooldown = (eventId) => {
    const state = { ...getState(eventId) }
    // 브라우저가 타이머를 조금 일찍 불렀다. 지금 풀면 서버가 아직 받지 않는다.
    const remaining = getRemainingCooldownMs(state.cooldownUntil, now())
    if (remaining > 0) {
      schedule(eventId, endCooldown, remaining)
      return
    }
    delete state.cooldownUntil
    setState(eventId, state.status === 'cooldown' ? IDLE : state)
  }

  // send 를 불러 반영하고 결과를 돌려준다. 그사이 세션이 바뀌었으면 null 이다. 시작할 수 있는지는 부르는 쪽이 본다.
  const run = async (eventId, syncedAtBefore, send) => {
    const { cooldownUntil } = getState(eventId)
    // 잠긴 동안 시작한 저장을 앞선 잠금의 타이머가 끝난 것으로 덮지 않게 한다.
    getSession().timers.delete(eventId)

    // 다른 탭에서 누른 반영이 아직 끝나지 않았거나 결과를 모른다.
    const otherLock = readSyncLock(storage, eventId, now())
    if (otherLock) {
      waitForResult(eventId, 'unknown', otherLock)
      return null
    }

    const lock = { startedAt: now(), syncedAtBefore }
    // 답을 받기 전에 화면을 새로 열어도 잠기도록 보내기 전에 적는다.
    writeSyncLock(storage, eventId, lock)
    setState(eventId, { status: 'syncing', ...lock })

    const startedSession = getSession()
    const outcome = await send()
    // 끝난 반영이면 그사이 세션이 바뀌었어도 잠가 둘 까닭이 없다.
    if (outcome.status !== 'unknown') clearSyncLock(storage, eventId, lock.startedAt)
    if (getSession() !== startedSession) return null

    if (outcome.status === 'unknown') {
      waitForResult(eventId, 'unknown', lock)
      return outcome
    }
    const cooldownMs = getCooldownMs(outcome)
    // 저장하지 못했으면 서버의 반영 시각은 그대로라 앞선 반영의 잠금이 이어진다.
    finish(eventId, outcome, cooldownMs > 0 ? now() + cooldownMs : cooldownUntil)
    return outcome
  }

  const sync = async (eventId, syncedAtBefore, cooldownUntil) => {
    seedCooldown(eventId, cooldownUntil)
    if (!canStartSync(getState(eventId), now())) return null
    return run(eventId, syncedAtBefore, () => syncSheet(eventId).then(toSyncOutcome, toSyncOutcome))
  }

  const relink = async (eventId, syncedAtBefore, payload, tabName) => {
    if (!canStartSave(getState(eventId))) return null
    return run(eventId, syncedAtBefore, async () => {
      const outcome = await relinkSheet(eventId, payload).then(toSyncOutcome, toSyncOutcome)
      // 카드가 보여 주는 탭이 아니라 저장하려던 탭이 없는 것이다.
      if (outcome.reason === 'tabMissing') return { ...outcome, tabName }
      // 시트나 탭, 항목을 바꾼 저장이다. 명단이 우연히 같아도 바뀐 내용이 없다고 알리지 않는다.
      return outcome.isSameContent ? { ...outcome, isSameContent: false } : outcome
    })
  }

  const check = async (eventId) => {
    const { status, startedAt, syncedAtBefore } = getState(eventId)
    if (status !== 'unknown' && status !== 'unchanged') return

    const lock = { startedAt, syncedAtBefore }
    const isLocked = getRemainingLockMs(startedAt, now()) > 0
    setState(eventId, { status: 'checking', ...lock })

    const startedSession = getSession()
    const event = await fetchEvent(eventId).catch(() => null)
    if (getSession() !== startedSession) return
    const sheet = event && toSheet(event)

    // 시각이 그대로여도 입력 예시와 이름은 다른 기기에서 고쳤을 수 있다.
    if (sheet?.sheetSyncedAt === syncedAtBefore) readListeners.forEach((listener) => listener(event))

    if (sheet && sheet.sheetSyncedAt !== syncedAtBefore) {
      clearSyncLock(storage, eventId, startedAt)
      // 시각만으로는 확인할 행이 있었는지 알 수 없다. 언제 끝났는지는 모르므로 서버가 준 남은 시간만큼만 잠근다.
      const outcome = { status: 'success', sheet, isIssuesUnknown: true }
      finish(eventId, outcome, event.sheetSyncCooldownUntil)
    } else if (isLocked) {
      // 2분이 지나기 전에 읽은 것이다. 답이 늦어 그사이 2분이 지났으면 바로 한 번 더 읽는다.
      waitForResult(eventId, sheet ? 'unchanged' : 'unknown', lock)
    } else if (sheet) {
      clearSyncLock(storage, eventId, startedAt)
      finish(eventId, { status: 'reenabled' })
    } else {
      setState(eventId, { status: 'unknown', ...lock })
    }
  }

  return {
    /**
     * 반영한다. syncedAtBefore 는 누를 때 화면이 보여 주던 반영 시각이다. 버튼이 꺼져 있을 상태면 아무 일도 하지 않는다.
     * cooldownUntil 은 그때 화면이 보여 주던 페이지의 sheetSyncCooldownUntil 이다. 화면이 seedCooldown 을 부르기 전에 눌러도 막는다.
     * 반영이 끝나면 30초 동안, 서버가 간격 때문에 받지 않았으면 서버가 알려 준 시간만큼 상태에 cooldownUntil(ms)을 두고 잠근다
     */
    sync,
    /**
     * 다시 고른 시트를 저장한다. payload 는 저장 요청의 본문, tabName 은 고른 탭의 이름이다.
     * 반영이 끝난 뒤의 잠금은 이 저장을 막지 않는다. 그 밖의 상태와 잠금은 sync 와 같고, 저장이 끝나면 반영이 잠긴다.
     * 화면이 이어서 할 일을 정하게 결과(toSyncOutcome)를 돌려준다. 시작하지 않았으면 null 이다
     */
    relink,
    /** 결과를 모를 때 반영 시각을 읽어 끝났는지 확인한다 */
    check,
    /** 안내를 닫는다. 반영이 끝난 뒤의 잠금은 남고, 반영 중이거나 결과를 모르는 동안의 안내는 닫히지 않는다 */
    dismiss: (eventId) => {
      const state = getState(eventId)
      if (canStartSave(state)) setState(eventId, withCooldown(eventId, IDLE, state.cooldownUntil))
    },
    /**
     * 목록이나 상세의 sheetSyncCooldownUntil 까지 반영을 잠그고 화면에 알린다. 이미 더 늦게까지 잠겼거나 2분 잠금이면 그대로 둔다.
     * 그리는 중에는 부르지 않는다. 그때는 getActiveCooldownUntil 로 계산만 한다
     */
    seedCooldown,
    /** 이 페이지의 상태. 바뀌지 않았으면 같은 객체다. 보일 안내는 getSyncNotice 로 만든다 */
    getState,
    /** 상태가 바뀔 때마다 부른다 */
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    /**
     * check 가 읽은 상세를 반영 시각이 그대로일 때 넘긴다. 상태를 바꾸기 전에 부르므로, 다시 저장할 수 있게 될 때는 화면이 새 값을 갖고 있다.
     * 상태에 담지 않는다. 남겨 두면 화면에 다시 들어왔을 때 새로 읽은 값을 옛 상세로 되돌린다
     */
    subscribeRead: (listener) => {
      readListeners.add(listener)
      return () => readListeners.delete(listener)
    },
  }
}
