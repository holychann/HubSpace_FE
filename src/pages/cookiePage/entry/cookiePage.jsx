import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { exchangeAuthSession } from '../../../apis/ApiClient'
import {
  consumeGoogleConsentReturnPath,
  hasPendingGoogleConsent,
} from '../../../utils/googleConsentStorage'
import LoadingSpinner from '../../../components/loadingSpinner/LoadingSpinner'
import { useHomeTheme } from '../../homePage/utils/homeTheme'
import { createOAuthCallbackHandler } from '../utils/oauthCallback'
import './cookiePage.css'

// 안내와 함께 홈으로 옮겨 가므로 기본(2초)보다 길게 보여 준다.
const LOGIN_TOAST_DURATION_MS = 4000

// 다른 화면에 다녀와도 같은 방문의 결과가 남아 있도록 컴포넌트 밖에 둔다. 새로 로그인하면 페이지를 다시 불러와 비워진다.
const handleOAuthCallback = createOAuthCallbackHandler({
  // 다른 탭의 refresh 와 같은 잠금 안에서 교환하고 새 세션을 저장한다.
  exchange: exchangeAuthSession,
  hasPendingConsent: hasPendingGoogleConsent,
  consumeReturnPath: consumeGoogleConsentReturnPath,
})

export default function CookiePage() {
  const navigate = useNavigate()
  // 로그인한 뒤 거쳐 가는 화면이라, 앞뒤 화면(홈 → 대시보드)과 같은 테마로 보여 흰 화면이 끼지 않게 한다.
  const { theme } = useHomeTheme()

  const { key, search } = useLocation()

  useEffect(() => {
    // 결과가 나오기 전에 다른 화면으로 옮겨 갔으면 토스트를 띄우거나 주소를 바꾸지 않는다. 돌아오면 그때 처리한다.
    let active = true

    // 주소로 바로 들어온 첫 effect 에서는 Toaster 가 아직 구독하기 전이라 토스트가 사라진다. 그래서 결과를 항상 Promise 로 받는다.
    handleOAuthCallback(key, search).then(({ to, errorMessage }) => {
      if (!active) return
      if (errorMessage) toast.error(errorMessage, { duration: LOGIN_TOAST_DURATION_MS })
      navigate(to, { replace: true })
    })

    return () => {
      active = false
    }
  }, [key, search, navigate])

  return (
    <div className='cookiePage' data-theme={theme}>
      <div className='cookiePage-loading'>
        <LoadingSpinner
          className='cookiePage-spinner'
          size={48}
          color='var(--cookie-page-spinner-color, var(--color-text))'
        />
        <p className='cookiePage-text'>로그인 중입니다...</p>
      </div>
    </div>
  )
}
