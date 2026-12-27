import { Outlet, useLocation } from 'react-router-dom'
import AuthNotice from '../authGate/AuthNotice'
import Header from '../header/Header'
import { hasAdminDarkDesign, useHomeTheme } from '../../pages/homePage/utils/homeTheme'
import './AdminLayout.css'

export default function AdminLayout() {
  const { pathname } = useLocation()
  // 다크 시안이 있는 화면(대시보드·종료된 이벤트·이벤트 생성·FILE/FORM 상세정보)만 홈과 같은 테마 설정을 따르고,
  // 목록에 없는 주소는 라이트로 둔다.
  const { theme, preference, changePreference } = useHomeTheme()
  const isDashboard = pathname === '/dashboard'
  const hasDarkDesign = hasAdminDarkDesign(pathname)
  const layoutTheme = hasDarkDesign ? theme : 'light'

  return (
    <div className='adminLayout' data-theme={layoutTheme}>
      {/* 관리 화면은 로그인한 상태로만 들어오므로 헤더 오른쪽에 닉네임이 보인다. */}
      <Header
        hasSession
        // 이벤트 생성·수정 화면에서는 로고가 대시보드로 돌아가고, 대시보드에서만 홈으로 간다.
        logoTo={isDashboard ? '/' : '/dashboard'}
        // 다크 시안이 없는 화면에는 테마 스위치를 두지 않는다.
        themePreference={preference}
        onThemeChange={hasDarkDesign ? changePreference : undefined}
      />
      <AuthNotice />
      {/* 이벤트 생성 화면의 안내 영상이 같은 테마의 그림을 고르도록 넘긴다(useOutletContext). */}
      <Outlet context={{ theme: layoutTheme }} />
    </div>
  )
}
