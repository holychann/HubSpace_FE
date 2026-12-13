import { isSameEventId, isValidEventDetail } from '../../userDetailPage/utils/eventDetailReuse.js'

const STORAGE_KEY_PREFIX = 'hubspace-result-session:'

const getDefaultStorage = () => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

const isValidSearchData = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length > 0 && entries.every(([k, v]) => typeof k === 'string' && typeof v === 'string')
}

export const saveResultSession = (eventId, { eventDetail, userSearchData }, storage = getDefaultStorage()) => {
  if (!storage || !eventId || !isValidEventDetail(eventDetail) || !isValidSearchData(userSearchData)) return

  try {
    storage.setItem(
      `${STORAGE_KEY_PREFIX}${String(eventId)}`,
      JSON.stringify({
        eventId: String(eventId),
        eventDetail,
        userSearchData,
      }),
    )
  } catch {
    // 프라이빗 브라우징·저장소 비활성화 환경에서는 세션 복구 없이 기본 state 흐름으로 동작한다.
  }
}

export const readResultSession = (eventId, storage = getDefaultStorage()) => {
  if (!storage || !eventId) return null

  try {
    const raw = storage.getItem(`${STORAGE_KEY_PREFIX}${String(eventId)}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.eventId !== String(eventId) ||
      !isValidEventDetail(parsed.eventDetail) ||
      !isValidSearchData(parsed.userSearchData)
    ) {
      return null
    }
    return {
      eventId: String(eventId),
      eventDetail: parsed.eventDetail,
      userSearchData: parsed.userSearchData,
    }
  } catch {
    return null
  }
}

// 이벤트가 종료·삭제로 확정되면 입력값(개인정보)이 든 기록을 남기지 않도록 해당 eventId 의 기록만 지운다.
export const clearResultSession = (eventId, storage = getDefaultStorage()) => {
  if (!storage || !eventId) return

  try {
    storage.removeItem(`${STORAGE_KEY_PREFIX}${String(eventId)}`)
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 애초에 저장되지 않았으므로 지울 것도 없다.
  }
}

// 종료·삭제가 확정된 뒤 /result 기록의 location.state 로 남기는 값.
// 입력값(개인정보)과 이벤트 정보는 빼고 어느 이벤트가 어떤 상태('closed' | 'notFound')로 확정됐는지만 둔다.
export const createUnavailableResultState = (eventId, status) => ({
  eventId: String(eventId),
  unavailableStatus: status,
})

// /result 진입 시 location.state → sessionStorage 순으로 조회 컨텍스트를 복구한다.
// URL 에는 개인정보 없이 eventId 만 두고, 입력값이 없는 직접 진입은 /search 로 돌려보낸다.
// 종료·삭제가 확정된 기록(createUnavailableResultState)은 다시 조회하지 않도록 'unavailable' 로 돌려준다.
export const resolveResultContext = ({ searchParamsEventId, locationState, storage = getDefaultStorage() }) => {
  const normalizedParamId =
    typeof searchParamsEventId === 'string' && searchParamsEventId.trim() ? searchParamsEventId.trim() : null
  const stateEventId =
    locationState?.eventId !== undefined && locationState?.eventId !== null && String(locationState.eventId).trim()
      ? String(locationState.eventId).trim()
      : null
  const eventId = normalizedParamId ?? stateEventId

  if (!eventId) {
    return { kind: 'missingEventId' }
  }

  // 같은 이벤트의 확정 상태가 남아 있으면 저장소를 읽지 않는다. 다른 이벤트의 것이거나 값이 잘못됐으면 무시한다.
  const unavailableStatus = locationState?.unavailableStatus
  if (
    isSameEventId(locationState?.eventId, eventId) &&
    (unavailableStatus === 'closed' || unavailableStatus === 'notFound')
  ) {
    return { kind: 'unavailable', eventId, status: unavailableStatus }
  }

  const stateMatchesEvent =
    locationState &&
    isSameEventId(locationState.eventId, eventId) &&
    isValidEventDetail(locationState.eventDetail) &&
    isValidSearchData(locationState.userSearchData)

  if (stateMatchesEvent) {
    return {
      kind: 'ready',
      eventId,
      eventDetail: locationState.eventDetail,
      userSearchData: locationState.userSearchData,
    }
  }

  const saved = readResultSession(eventId, storage)
  if (saved) {
    return {
      kind: 'ready',
      eventId: saved.eventId,
      eventDetail: saved.eventDetail,
      userSearchData: saved.userSearchData,
    }
  }

  return { kind: 'needsInput', eventId }
}
