// 대시보드 이벤트 목록의 탭 내 메모리 캐시. 새로고침하면 초기화된다.
const FRESH_DURATION_MS = 60 * 1000

// events가 null이면 캐시 없음. session은 캐시를 비울 때마다 증가해 화면이 다시 조회하게 한다.
let snapshot = { events: null, count: 0, fetchedAt: 0, session: 0 }
// 캐시가 바뀔 때마다 증가한다. 조회 시작 이후 값이 바뀌었으면 그 응답은 버린다.
let version = 0
let pendingLoad = null
const listeners = new Set()

const setSnapshot = (next) => {
  snapshot = next
  listeners.forEach((listener) => listener())
}

const markChanged = () => {
  version += 1
  pendingLoad = null
}

export const subscribeEventListCache = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getEventListCache = () => snapshot

export const isEventListCacheFresh = () =>
  snapshot.events !== null && Date.now() - snapshot.fetchedAt < FRESH_DURATION_MS

// 진행 중인 조회가 있으면 공유한다. 조회 도중 캐시가 바뀌었으면 응답을 반영하지 않는다.
export const loadEventList = (fetchEventList) => {
  if (pendingLoad) return pendingLoad

  const startedVersion = version
  const request = fetchEventList().then(({ events, count }) => {
    if (version !== startedVersion) return
    pendingLoad = null
    setSnapshot({ ...snapshot, events, count, fetchedAt: Date.now() })
  })
  request.catch(() => {
    if (pendingLoad === request) pendingLoad = null
  })

  pendingLoad = request
  return request
}

// 캐시가 새것이어도 목록을 다시 읽는다. 읽은 목록이 화면에 보이면 true 를 돌려준다.
// 읽는 사이에 다른 카드의 반영이 끝나 캐시가 바뀌었으면 읽은 목록은 버려지므로 false 다.
export const reloadEventList = async (fetchEventList) => {
  const { fetchedAt } = snapshot
  await loadEventList(fetchEventList)
  return snapshot.fetchedAt !== fetchedAt
}

// 생성 성공 시 목록은 유지하되 다음 진입 때 다시 조회하게 한다.
export const invalidateEventListCache = () => {
  markChanged()
  if (snapshot.events !== null) setSnapshot({ ...snapshot, fetchedAt: 0 })
}

// 제목 수정·삭제는 유효 시간을 연장하지 않으므로 fetchedAt을 그대로 둔다.
export const updateCachedEventTitle = (eventId, eventTitle) => {
  if (snapshot.events === null) return
  markChanged()
  setSnapshot({
    ...snapshot,
    events: snapshot.events.map((event) =>
      event.id === eventId ? { ...event, eventTitle } : event,
    ),
  })
}

// 시트를 반영한 뒤 카드가 보여 주는 값만 맞춘다. 제목 수정처럼 fetchedAt 은 그대로 둔다.
// 시트와 탭의 ID 는 상세를 다시 읽어 안 결과에만 있다. 없으면 카드의 시트 링크를 그대로 둔다.
// 목록을 읽을 때의 잠금(sheetSyncCooldownUntil)은 앞선 반영의 것이라 비운다. 새 잠금은 sheetSyncStore 가 쥔다.
export const updateCachedSheetSync = (
  eventId,
  { count, fileName, sheetSpreadsheetId, sheetTabId, sheetTabName, sheetSyncedAt },
) => {
  if (!snapshot.events?.some((event) => event.id === eventId)) return
  markChanged()
  const synced = {
    count,
    fileName,
    sheetTabName,
    sheetSyncedAt,
    sheetSyncCooldownUntil: null,
    ...(sheetSpreadsheetId && { sheetSpreadsheetId, sheetTabId }),
  }
  setSnapshot({
    ...snapshot,
    events: snapshot.events.map((event) =>
      event.id === eventId ? { ...event, ...synced } : event,
    ),
  })
}

export const removeCachedEvent = (eventId) => {
  if (snapshot.events === null) return
  markChanged()
  const events = snapshot.events.filter((event) => event.id !== eventId)
  const removedCount = snapshot.events.length - events.length
  setSnapshot({ ...snapshot, events, count: Math.max(snapshot.count - removedCount, 0) })
}

// 상세정보를 다시 불러왔을 때 진행 중 목록을 서버 상태에 맞춘다. 저장 응답을 받지 못해도 목록에 예전 이름이 남지 않게 한다.
export const syncCachedEvent = ({ id, eventTitle, isActive }) => {
  if (isActive === true) updateCachedEventTitle(id, eventTitle)
  else if (isActive === false) removeCachedEvent(id)
}

export const clearEventListCache = () => {
  markChanged()
  setSnapshot({ events: null, count: 0, fetchedAt: 0, session: snapshot.session + 1 })
}
