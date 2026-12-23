import { useCallback, useEffect, useState } from 'react'
import { isLocalPreviewMode } from '../../../mocks/localPreview'
import { apiGetPrivate } from '../../../utils/ApiUtil'
import {
  getAuthEventName,
  getAuthSessionId,
  hasValidSession,
  subscribeAuthRecovery,
} from '../../../utils/authStorage'
import {
  getCachedIsAdmin,
  getCachedNickname,
  saveUserProfile,
  subscribeUserProfile,
} from '../../../utils/nicknameCache'
import { createSessionSingleFlight } from '../../../utils/singleFlight'
import {
  createProfileState,
  retryProfileState,
  settleProfileState,
  syncProfileState,
} from '../utils/userProfileState'

// 헤더와 관리자 확인(ServiceAdminGate)이 동시에 조회해도 요청은 한 번만 보낸다.
// 조회 도중 로그아웃·재로그인했으면 실패로 끝나 이전 계정의 닉네임과 관리자 여부를 저장하지 않는다.
const singleFlight = createSessionSingleFlight(getAuthSessionId)

const fetchUserProfile = () =>
  singleFlight('/user', () => apiGetPrivate('/user')).then((res) => {
    const payload = res?.data ?? res
    const profile = {
      nickname: payload?.nickname || payload?.username || null,
      isAdmin: payload?.isAdmin === true,
    }
    saveUserProfile(profile)
    return profile
  })

// 로컬 미리보기에는 로그인 세션이 없어 늘 로그인한 것으로 본다.
const readCurrentProfile = () => ({
  sessionId: getAuthSessionId(),
  nickname: getCachedNickname(),
  isAdmin: getCachedIsAdmin(),
  hasSession: isLocalPreviewMode || hasValidSession(),
})

// 저장된 프로필이나 로그인 세션이 바뀌었을 수 있을 때마다 onChange 를 부른다.
// 이 탭의 로그아웃은 프로필을 먼저 비우고 세션 id 를 바꾼 뒤 세션 알림을 보내고,
// 다른 탭의 로그인은 세션 id 다음에 access 토큰을 쓰므로 세 가지를 모두 듣는다.
const subscribeProfileChanges = (onChange) => {
  const authEventName = getAuthEventName()
  const unsubscribeProfile = subscribeUserProfile(onChange)
  const unsubscribeRecovery = subscribeAuthRecovery(onChange)
  window.addEventListener(authEventName, onChange)
  return () => {
    unsubscribeProfile()
    unsubscribeRecovery()
    window.removeEventListener(authEventName, onChange)
  }
}

// 헤더의 닉네임과 서비스 관리자 여부. 둘 다 저장돼 있으면 GET /user 를 부르지 않는다.
// 로그아웃하거나 다른 계정으로 로그인하면 이전 값을 바로 버리고 새 세션으로 다시 조회한다.
// 값의 뜻은 userProfileState.js 에 있다.
export const useUserProfile = () => {
  const [profile, setProfile] = useState(() => createProfileState(readCurrentProfile()))
  const { sessionId, nickname, isAdmin, status } = profile

  useEffect(() => {
    if (status !== 'loading') return undefined

    let isActive = true
    // 실패하면 헤더는 기본 문구를 보여 주고 다음 진입 때 다시 조회한다. 관리자 확인 화면은 retry 를 쓴다.
    const settle = (fetched) => isActive && setProfile((prev) => settleProfileState(prev, sessionId, fetched))
    fetchUserProfile().then(settle, () => settle(null))

    return () => {
      isActive = false
    }
  }, [sessionId, status])

  useEffect(() => {
    const sync = () => {
      const current = readCurrentProfile()
      setProfile((prev) => syncProfileState(prev, current))
    }
    const unsubscribe = subscribeProfileChanges(sync)
    // 처음 그린 뒤 구독하기 전에 바뀐 것도 놓치지 않는다.
    sync()
    return unsubscribe
  }, [])

  const retry = useCallback(() => setProfile(retryProfileState), [])

  return { sessionId, nickname, isAdmin, status, retry }
}
