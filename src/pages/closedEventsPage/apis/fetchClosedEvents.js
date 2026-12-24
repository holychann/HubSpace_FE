import { useCallback, useEffect, useState } from 'react'
import { apiGetPrivate } from '../../../utils/ApiUtil'
import { getAuthSessionId, hasValidSession, subscribeAuthRecovery } from '../../../utils/authStorage'
import { AuthSessionChangedError } from '../../../utils/authRefresh'
import { sortByClosedAtDesc } from '../utils/closedEventDate'

// 종료 목록은 자주 보는 화면이 아니고 서버도 캐시하지 않으므로, 대시보드와 달리 들어올 때마다 새로 읽는다.
export const useFetchClosedEvents = () => {
  // attempt 가 바뀔 때마다 다시 조회한다. 조회 중인지와 함께 한 상태로 두어야 retry 가 조회 중에 요청을 겹치지 않는다.
  const [state, setState] = useState({ events: [], loading: true, error: null, attempt: 0 })
  const { events, loading, error, attempt } = state

  useEffect(() => {
    let isMounted = true
    const startedSessionId = getAuthSessionId()

    apiGetPrivate('/v1/events/closed')
      .then((res) => {
        if (!isMounted) return
        const payload = res?.data ?? res
        const closedEvents = Array.isArray(payload?.events) ? payload.events : []
        setState((prev) => ({ ...prev, events: sortByClosedAtDesc(closedEvents), loading: false, error: null }))
      })
      .catch((err) => {
        if (!isMounted) return
        // 조회 중 다른 계정으로 세션이 바뀌어 이전 계정의 요청을 취소했으면, 새 세션으로 한 번 다시 조회한다.
        // 새 세션의 토큰이 아직 쓰이지 않았으면 오류를 보여 주고 인증 복구 알림을 기다린다.
        if (err instanceof AuthSessionChangedError && getAuthSessionId() !== startedSessionId && hasValidSession()) {
          setState((prev) => ({ ...prev, loading: true, error: null, attempt: prev.attempt + 1 }))
          return
        }
        setState((prev) => ({
          ...prev,
          events: [],
          loading: false,
          error: err?.message ?? '종료된 페이지를 불러오지 못했습니다',
        }))
      })

    return () => {
      isMounted = false
    }
  }, [attempt])

  // 조회 중이면 무시한다. 같은 주소의 요청이 진행 중일 때 또 보내면 중복 요청 차단에 걸려 실패로 보인다.
  const retry = useCallback(() => {
    setState((prev) => (prev.loading ? prev : { events: [], loading: true, error: null, attempt: prev.attempt + 1 }))
  }, [])

  // 불러오지 못한 동안만 이 탭·다른 탭의 인증 복구를 기다렸다가 다시 조회한다.
  useEffect(() => (error ? subscribeAuthRecovery(retry) : undefined), [error, retry])

  const removeEventLocally = useCallback((eventId) => {
    setState((prev) => ({ ...prev, events: prev.events.filter((event) => event.id !== eventId) }))
  }, [])

  // 목록을 읽은 뒤 달라진 서버 상태(복구 기한 만료·관리자 종료)를 다시 조회하지 않고 그 행에만 반영한다.
  const updateEventLocally = useCallback((eventId, patch) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((event) => (event.id === eventId ? { ...event, ...patch } : event)),
    }))
  }, [])

  return { events, loading, error, retry, removeEventLocally, updateEventLocally }
}
