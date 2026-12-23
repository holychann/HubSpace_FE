import { Suspense, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import LoadingSpinner from '../loadingSpinner/LoadingSpinner'
import { useUserProfile } from '../header/apis/fetchUserInfo'
import { hasAdminDarkDesign, useHomeTheme } from '../../pages/homePage/utils/homeTheme'
import { getServiceAdminGateView } from './serviceAdminGateView'
import '../authGate/AuthGate.css'

// 로그인이 만료됐을 때 안내를 띄우고 이동하는 시간(ApiClient.js 의 handleAuthFailure)보다 조금 길게 둔다.
const SIGNED_OUT_REDIRECT_DELAY_MS = 300

// 로그인 확인 화면(AuthGate)에 이어서 보이므로 모양을 같게 둔다.
function AdminChecking({ theme }) {
  return (
    <div className='authGate' data-theme={theme}>
      <div className='authGate-panel' role='status'>
        <LoadingSpinner
          className='authGate-spinner'
          size={48}
          color='var(--auth-gate-spinner-color, var(--color-text))'
        />
        <p className='authGate-text'>권한을 확인하고 있습니다...</p>
      </div>
    </div>
  )
}

// 세션이 끝났다. 관리 화면은 이미 걷었고 로그인 화면으로 보낸다.
// 다른 탭에서 다른 계정으로 로그인할 때도 이전 토큰을 지우고 새 토큰을 쓰는 사이가 잠깐 이렇게 보이므로 조금 기다린다.
function SignedOut({ theme }) {
  const [isLeaving, setIsLeaving] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLeaving(true), SIGNED_OUT_REDIRECT_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return isLeaving ? <Navigate to='/login' replace /> : <AdminChecking theme={theme} />
}

// 서비스 관리 화면(/admin)은 관리자만 들어온다. 관리자가 아니면 화면 코드를 내려받지 않고 대시보드로 보낸다.
// 열어 둔 동안 로그아웃하거나 다른 계정으로 바뀌면 이전 관리자가 보던 내용을 바로 걷는다.
// 이 파일은 모든 방문자가 받는 주 묶음에 들어가므로 관리 화면의 문구나 데이터를 넣지 않는다. 실제 차단은 서버가 한다.
export default function ServiceAdminGate({ children }) {
  const { sessionId, isAdmin, status, retry } = useUserProfile()
  const { pathname } = useLocation()
  const { theme } = useHomeTheme()
  const gateTheme = hasAdminDarkDesign(pathname) ? theme : 'light'

  switch (getServiceAdminGateView({ isAdmin, status })) {
    case 'signedOut':
      return <SignedOut theme={gateTheme} />
    case 'denied':
      return <Navigate to='/dashboard' replace />
    case 'open':
      // 관리자에서 다른 관리자로 바뀌어도 불러온 내용과 입력이 남지 않게 세션마다 새로 그린다.
      return (
        <Suspense key={sessionId} fallback={<AdminChecking theme={gateTheme} />}>
          {children}
        </Suspense>
      )
    case 'failed':
      return (
        <div className='authGate' data-theme={gateTheme}>
          <div className='authGate-panel' role='alert'>
            <p className='authGate-text'>권한을 확인하지 못했습니다.</p>
            <p className='authGate-subtext'>네트워크 연결을 확인한 뒤 다시 시도해주세요.</p>
            <button type='button' className='authGate-retry' onClick={retry}>
              다시 시도
            </button>
          </div>
        </div>
      )
    default:
      return <AdminChecking theme={gateTheme} />
  }
}
