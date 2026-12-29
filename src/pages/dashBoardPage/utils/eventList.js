import { toSheetSyncCooldownUntil } from '../../../utils/sheetSync.js'

/**
 * 진행 중 목록의 답에서 화면이 쓰는 목록과 개수를 꺼낸다. now 는 답을 받은 때(ms)다.
 * 반영이 잠긴 남은 초(sheetSyncRetryAfterSeconds)는 끝나는 때(sheetSyncCooldownUntil)로 바꿔 두어, 캐시에 남은 목록을 다시 그려도 지난 만큼 줄어 있다.
 */
export const toEventList = (res, now = Date.now()) => {
  const payload = res?.data ?? res
  const events = Array.isArray(payload?.events) ? payload.events : []
  return {
    events: events.map(({ sheetSyncRetryAfterSeconds, ...event }) => ({
      ...event,
      sheetSyncCooldownUntil: toSheetSyncCooldownUntil(sheetSyncRetryAfterSeconds, now),
    })),
    count: typeof payload?.count === 'number' ? payload.count : events.length,
  }
}
