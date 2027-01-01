import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import { relinkSheet, syncSheet } from '../../apis/sheetApi'
import { fetchSheetEventDetail } from '../../pages/csvDetailPage/apis/fetchAdminEventDetail'
import { refreshEventList } from '../../pages/dashBoardPage/apis/fetchEvents'
import { getAuthSessionId } from '../../utils/authStorage'
import { invalidateEventListCache } from '../../utils/eventListCache'
import {
  canStartSave,
  canStartSync,
  getActiveCooldownUntil,
  getCooldownText,
  getCountdownEnd,
  getCountdownTime,
  getSyncAnnouncement,
  getSyncNotice,
} from '../../utils/sheetSync'
import { createSheetSyncStore } from '../../utils/sheetSyncStore'

// 저장소를 막아 둔 브라우저에서는 읽는 것만으로 오류가 난다.
const getLocalStorage = () => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

// 목록을 다시 읽거나 다른 화면에 다녀와도 진행 상태와 안내가 이어지게 앱에 하나만 둔다.
const { sync, relink, check, dismiss, seedCooldown, getState, subscribe, subscribeRead } =
  createSheetSyncStore({
    getSessionId: getAuthSessionId,
    syncSheet: (eventId) => syncSheet(eventId).finally(fetchSheetEventDetail.expire),
    relinkSheet: (eventId, payload) =>
      relinkSheet(eventId, payload).finally(() => {
        fetchSheetEventDetail.expire()
        // 반영 결과에는 시트와 탭의 ID 가 없어 목록의 시트 링크를 맞출 수 없다. 대시보드를 열 때 다시 읽게 한다.
        invalidateEventListCache()
      }),
    fetchEvent: fetchSheetEventDetail,
    storage: getLocalStorage(),
  })

const subscribeSecond = (onSecond) => {
  const timer = setInterval(onSecond, 1000)
  return () => clearInterval(timer)
}
const subscribeNothing = () => () => {}

// 다른 반영이 먼저 끝났을 때. 새 명단이 화면에 보이면 안내를 닫고, 읽지 못했으면 다시 누를 수 있게 둔다.
const refresh = async (eventId, reload) => {
  if (await reload()) dismiss(eventId)
}

/**
 * 페이지 하나의 시트 내용 반영. 시트 줄과 안내가 같은 페이지로 각자 불러도 상태는 하나다.
 * @param event 시트로 만든 페이지(sheetSpreadsheetId 가 있음). 누를 때 화면이 보여 주던 반영 시각을 함께 넘긴다.
 *   서버가 알려 준 잠금이 끝나는 때(sheetSyncCooldownUntil)가 있으면 처음 그릴 때부터 잠근다
 * @param {{ isRelinking?: boolean, onEventRead?: (event) => void }} options isRelinking 은 상세정보에서 다시 고르는 중인지. 안내가 가리키는 버튼이 다르다.
 *   onEventRead 는 반영 시각을 확인하며 읽은 상세를 받는다(subscribeRead). 읽은 것을 옮길 화면만 넘긴다
 * @returns sheet 는 마지막으로 반영한 인원, 시트 이름, 탭 이름, 시각이다. 반영한 적이 없으면 undefined.
 *   isIssuesUnknown 은 답을 받지 못하고 시각이 바뀐 것만 보았는지다. 그때는 sheet 에 시트와 탭의 ID 도 있다.
 *   isConflict 는 다른 반영이 먼저 끝났는지다. canSync 는 '시트 내용 반영' 버튼을 켜 둘지, canSave 는 다시 고른 시트를 저장할 수 있는지다.
 *   반영이 끝난 뒤의 30초 잠금은 canSync 만 끄고, 그동안 버튼에 적을 남은 시간('30초')이 cooldownText 다(아니면 null).
 *   notice 는 getSyncNotice 의 안내(없으면 null), announcement 는 화면 낭독기가 한 번 읽을 글(없으면 빈 글),
 *   announcementId 는 그 글을 담은 요소의 id, buttonId 는 '시트 내용 반영' 버튼의 id 다. 나머지는 상태와 누르는 함수다
 */
export const useSheetSync = (event, { isRelinking = false, onEventRead } = {}) => {
  const { id, sheetSyncedAt, sheetSyncCooldownUntil } = event
  const storedState = useSyncExternalStore(subscribe, () => getState(id))
  // 서버가 알려 준 잠금은 그린 뒤에 스토어에 적는다. 첫 화면에 켜진 버튼이 비치지 않게 그릴 때는 함께 계산한다.
  const cooldownUntil = useSyncExternalStore(subscribe, () =>
    getActiveCooldownUntil(getState(id), sheetSyncCooldownUntil, Date.now()),
  )
  // 남은 시간을 적는 동안만 매초 다시 그린다. 끝나는 때는 스토어가 상태를 바꿔 알린다.
  const countdownEnd = getCountdownEnd({ ...storedState, cooldownUntil })
  const now = useSyncExternalStore(countdownEnd === null ? subscribeNothing : subscribeSecond, () =>
    getCountdownTime(countdownEnd, Date.now()),
  )
  const state = { ...storedState, cooldownUntil }

  const canSeedCooldown = canStartSave(storedState)

  useEffect(() => {
    if (canSeedCooldown) seedCooldown(id, sheetSyncCooldownUntil)
  }, [id, sheetSyncCooldownUntil, canSeedCooldown])

  const handleEventRead = useEffectEvent((readEvent) => {
    if (readEvent.id === id) onEventRead?.(readEvent)
  })
  useEffect(() => subscribeRead((readEvent) => handleEventRead(readEvent)), [])

  // 결과를 모르는 채 화면을 새로 열었으면 반영 시각을 한 번 읽는다. 상태를 보고 부르면 읽지 못할 때마다 되풀이하고,
  // 방금 응답이 끊겨 확인을 권하는 안내도 건너뛴다. 그 밖의 상태에서는 아무 일도 하지 않는다.
  useEffect(() => {
    check(id)
  }, [id])

  return {
    isSyncing: state.status === 'syncing',
    isConflict: state.status === 'conflict',
    canSync: canStartSync(state, now),
    canSave: canStartSave(state),
    cooldownText: getCooldownText(state, now),
    sheet: state.sheet,
    isIssuesUnknown: state.isIssuesUnknown === true,
    notice: getSyncNotice(state, event, now, isRelinking),
    announcement: getSyncAnnouncement(state, event, isRelinking),
    announcementId: `sheetSync-announcement-${id}`,
    buttonId: `sheetSync-button-${id}`,
    sync: () => sync(id, sheetSyncedAt, sheetSyncCooldownUntil),
    // 다시 고른 시트를 저장한다. 결과(toSyncOutcome)를 돌려준다
    relink: (payload, tabName) => relink(id, sheetSyncedAt, payload, tabName),
    check: () => check(id),
    dismiss: () => dismiss(id),
    // reload 는 최신 정보를 다시 읽는 함수. 새 값이 화면에 보이면 true 를 돌려준다
    refresh: (reload = refreshEventList) => refresh(id, reload),
  }
}
