import { useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAuthEventName, hasValidSession } from '../../../utils/authStorage'
import { clearGoogleConsentRequests } from '../../../utils/googleConsentStorage'
import { isLocalPreviewMode } from '../../../mocks/localPreview'

const startGoogleLogin = () => {
  // 권한을 받으러 가는 길(reauthorize=true)은 여기를 지나지 않아, 돌아올 화면과 입력값이 그대로 남는다.
  clearGoogleConsentRequests()
  window.location.href = `${import.meta.env.VITE_SERVER_DOMAIN}/oauth2/authorization/google`
}

const subscribeToSession = (onChange) => {
  const authEventName = getAuthEventName()
  window.addEventListener(authEventName, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(authEventName, onChange)
    window.removeEventListener('storage', onChange)
  }
}

// 홈과 문의하기 화면이 함께 쓴다. 로그인 상태면 대시보드로, 아니면 Google 로그인으로 보낸다.
export function usePublicSession() {
  const navigate = useNavigate()
  // 마지막 값은 빌드에서 화면을 HTML 로 미리 그릴 때 쓴다. 로그인하지 않은 방문자로 그린다.
  const validSession = useSyncExternalStore(subscribeToSession, hasValidSession, () => false)
  const hasSession = isLocalPreviewMode || validSession

  const handleStart = () => {
    if (hasSession) navigate('/dashboard')
    else startGoogleLogin()
  }

  return { hasSession, handleStart }
}
