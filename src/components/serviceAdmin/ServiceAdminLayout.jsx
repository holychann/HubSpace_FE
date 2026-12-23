import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router-dom'
import hubspaceLogo from '../../assets/default/hubspace-logo.png'
import { useHomeTheme } from '../../pages/homePage/utils/homeTheme'
import { getCachedNickname } from '../../utils/nicknameCache'
import ServiceAdminIcon from './ServiceAdminIcon'
import './ServiceAdminLayout.css'

// 화면이 있는 메뉴만 둔다. 현황은 그 화면을 만드는 단계에서 더한다.
const MENU = [
  { to: '/admin/pages', label: '조회 페이지', icon: 'file-search' },
  { to: '/admin/members', label: '회원', icon: 'users' },
  { to: '/admin/logs', label: '작업 기록', icon: 'history' },
]

// 서비스 관리(/admin) 화면의 틀. 회원이 자기 조회 페이지를 다루는 AdminLayout 과 다른, 관리자 전용 화면이다.
// 넓은 화면은 왼쪽 사이드바, 모바일은 아래 메뉴로 옮겨 다닌다. 테마는 다른 화면에서 고른 값을 따르고 여기에는 스위치를 두지 않는다.
export default function ServiceAdminLayout() {
  const { theme } = useHomeTheme()
  const { pathname } = useLocation()
  // 모바일 상세 화면은 아래쪽을 조치 버튼이 쓰고, 목록으로는 위의 뒤로 링크로 돌아간다.
  const memberDetail = useMatch('/admin/members/:id')
  const pageDetail = useMatch('/admin/pages/:id')
  const isDetail = memberDetail !== null || pageDetail !== null

  return (
    <div
      className={`serviceAdmin serviceAdminTheme${isDetail ? ' serviceAdmin--detail' : ''}`}
      data-theme={theme}
    >
      <aside className='serviceAdmin-sidebar'>
        <Link to='/admin/members' className='serviceAdmin-logo'>
          <img src={hubspaceLogo} alt='ListToFind' />
          <span>관리</span>
        </Link>
        <nav className='serviceAdmin-menu' aria-label='서비스 관리 메뉴'>
          {MENU.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} className='serviceAdmin-menuItem'>
              <ServiceAdminIcon name={icon} />
              {label}
            </NavLink>
          ))}
        </nav>
        <Link to='/dashboard' className='serviceAdmin-menuItem'>
          <ServiceAdminIcon name='arrow-left' />내 대시보드
        </Link>
        <div className='serviceAdmin-account'>
          <span className='serviceAdmin-account__name'>{getCachedNickname()}</span>
          <span className='serviceAdmin-account__role'>관리자</span>
        </div>
      </aside>

      {/* 스크롤 자리가 화면마다 새로 시작하도록 주소가 바뀌면 다시 만든다. */}
      <main key={pathname} className='serviceAdmin-main'>
        <Outlet />
      </main>

      <nav className='serviceAdmin-bottomMenu' aria-label='서비스 관리 메뉴'>
        {MENU.map(({ to, label, icon }) => (
          <NavLink key={to} to={to} className='serviceAdmin-bottomMenu__item'>
            <ServiceAdminIcon name={icon} size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
