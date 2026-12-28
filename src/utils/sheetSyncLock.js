// 반영을 누른 시각을 브라우저에 적어 둔다. 결과를 모르는 채 화면을 새로 열어도 2분 동안 다시 누르지 않게 한다.
// 스프레드시트 ID, 시트 이름, 탭 이름은 남기지 않는다.
import { getRemainingLockMs } from './sheetSync.js'

const getKey = (eventId) => `sheetSyncPending:${eventId}`

const parseLock = (stored) => {
  const { startedAt, syncedAtBefore } = JSON.parse(stored) ?? {}
  return Number.isFinite(startedAt) && typeof syncedAtBefore === 'string'
    ? { startedAt, syncedAtBefore }
    : null
}

/** 2분이 지나지 않은 기록 { startedAt, syncedAtBefore }. 없거나 읽을 수 없으면 null 이다. */
export const readSyncLock = (storage, eventId, now) => {
  try {
    const lock = parseLock(storage.getItem(getKey(eventId)))
    return lock && getRemainingLockMs(lock.startedAt, now) > 0 ? lock : null
  } catch {
    return null
  }
}

export const writeSyncLock = (storage, eventId, { startedAt, syncedAtBefore }) => {
  try {
    storage.setItem(getKey(eventId), JSON.stringify({ startedAt, syncedAtBefore }))
  } catch {
    // 저장소를 쓸 수 없으면 이 화면이 열려 있는 동안만 잠근다.
  }
}

/** startedAt 에 누른 기록만 지운다. 그사이 다른 탭이 새로 누르고 적은 기록은 그 탭의 것이라 둔다. */
export const clearSyncLock = (storage, eventId, startedAt) => {
  try {
    const lock = parseLock(storage.getItem(getKey(eventId)))
    if (lock?.startedAt === startedAt) storage.removeItem(getKey(eventId))
  } catch {
    // 지우지 못한 기록도 2분이 지나면 쓰지 않는다.
  }
}
