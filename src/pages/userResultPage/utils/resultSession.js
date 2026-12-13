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

// /result 진입 시 location.state → sessionStorage 순으로 조회 컨텍스트를 복구한다.
// URL 에는 개인정보 없이 eventId 만 두고, 입력값이 없는 직접 진입은 /search 로 돌려보낸다.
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
