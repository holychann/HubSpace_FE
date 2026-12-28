import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { apiGetPrivate } from '../../../utils/ApiUtil'
import { subscribeAuthRecovery } from '../../../utils/authStorage'
import {
  getEventListCache,
  invalidateEventListCache,
  isEventListCacheFresh,
  loadEventList,
  removeCachedEvent,
  subscribeEventListCache,
} from '../../../utils/eventListCache'
import { createSingleFlight } from '../../../utils/singleFlight'

const fetchEventList = async () => {
  const res = await apiGetPrivate('/v1/events')
  const payload = res?.data ?? res
  const eventList = Array.isArray(payload?.events) ? payload.events : []
  const totalCount = typeof payload?.count === 'number' ? payload.count : eventList.length
  return { events: eventList, count: totalCount }
}

const notifyRefreshFailure = () =>
  toast.error('조회 페이지 목록을 갱신하지 못했습니다.', { duration: 2000 })

const singleFlight = createSingleFlight()

// 캐시가 새것이어도 목록을 다시 읽는다. 새 목록이 화면에 보이면 true, 읽지 못했으면 알리고 false 를 돌려준다.
export const refreshEventList = () =>
  singleFlight('events', async () => {
    invalidateEventListCache()
    try {
      await loadEventList(fetchEventList)
    } catch {
      notifyRefreshFailure()
      return false
    }
    // 읽는 사이에 다른 카드의 반영이 끝나 캐시가 바뀌었으면 읽은 목록은 버려졌다.
    return isEventListCacheFresh()
  })

export const useFetchEvents = () => {
  const cache = useSyncExternalStore(subscribeEventListCache, getEventListCache)
  // 캐시가 비워진 뒤에는 이전 세션의 조회 오류를 보여주지 않는다.
  const [failure, setFailure] = useState({ session: -1, message: null })
  // 다시 시도할 때마다 늘려 같은 세션에서도 조회를 다시 시작한다.
  const [attempt, setAttempt] = useState(0)
  const { session } = cache

  useEffect(() => {
    if (isEventListCacheFresh()) return

    let isMounted = true
    const hasCache = getEventListCache().events !== null

    loadEventList(fetchEventList).catch((err) => {
      if (!isMounted) return

      // 캐시가 있으면 기존 목록을 유지하고, 다음 진입 때 다시 조회한다.
      if (hasCache) {
        notifyRefreshFailure()
        return
      }
      setFailure({ session, message: err?.message ?? '조회 페이지 목록을 불러오지 못했습니다' })
    })

    return () => {
      isMounted = false
    }
  }, [session, attempt])

  const error = failure.session === session ? failure.message : null
  const events = cache.events ?? []
  const loading = cache.events === null && !error

  // 실패 표시를 지우고 다시 조회한다. 진행 중인 조회가 있으면 loadEventList 가 그 조회를 함께 쓰고,
  // 캐시가 최신이면 요청하지 않는다. 이전 조회의 늦은 실패는 정리된 effect 라 반영하지 않는다.
  const retry = useCallback(() => {
    setFailure({ session: -1, message: null })
    setAttempt((value) => value + 1)
  }, [])

  // 불러오지 못한 동안만 이 탭·다른 탭의 인증 복구를 기다렸다가 다시 조회한다. 목록이 있거나 불러오는 중에는
  // 같은 세션의 토큰 갱신으로 다시 조회하지 않는다(겹친 조회가 중복 요청 차단에 걸려 목록이 사라졌던 문제).
  useEffect(() => (error ? subscribeAuthRecovery(retry) : undefined), [error, retry])

  return {
    events,
    count: cache.count,
    loading,
    error,
    retry,
    removeEventLocally: removeCachedEvent,
  }
}
