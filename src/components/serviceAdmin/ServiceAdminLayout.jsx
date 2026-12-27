import { useCallback, useMemo } from 'react'
import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router-dom'
import hubspaceLogo from '../../assets/default/hubspace-logo.png'
import { useHomeTheme } from '../../pages/homePage/utils/homeTheme'
import { fetchIssueCount } from '../../pages/serviceAdminPage/apis/serviceAdminApi'
import { useServiceAdminResource } from '../../pages/serviceAdminPage/apis/useServiceAdminResource'
import { usePageSyncFinish } from '../../pages/serviceAdminPage/component/usePageSync'
import { formatCount } from '../../pages/serviceAdminPage/utils/serviceAdminFormat'
import { getCachedNickname } from '../../utils/nicknameCache'
import AuthNotice from '../authGate/AuthNotice'
import ServiceAdminIcon from './ServiceAdminIcon'
import './ServiceAdminLayout.css'

const OVERVIEW_PATH = '/admin'
const PAGES_PATH = '/admin/pages'
const MENU = [
  { to: OVERVIEW_PATH, label: '현황', icon: 'layout-dashboard' },
  { to: PAGES_PATH, label: '조회 페이지', icon: 'file-search' },
  { to: '/admin/members', label: '회원', icon: 'users' },
  { to: '/admin/logs', label: '작업 기록', icon: 'history' },
]

// 조회할 것이 하나뿐이라 늘 같은 값이다.
const ISSUE_COUNT_QUERY = 'issue-count'

// 조회 페이지 메뉴에 붙는 동기화 이상 개수. 넓은 화면은 숫자로, 모바일은 점으로 보이고 화면 낭독기에는 글로 알린다.
function IssueBadge({ count, compact = false }) {
  return (
    <span className={compact ? 'serviceAdmin-bottomMenu__badge' : 'serviceAdmin-menuItem__badge'}>
      <span className='serviceAdmin-visuallyHidden'>동기화 이상 {formatCount(count)}개</span>
      {!compact && <span aria-hidden='true'>{formatCount(count)}</span>}
    </span>
  )
}

// 서비스 관리(/admin) 화면의 틀. 회원이 자기 조회 페이지를 다루는 AdminLayout 과 다른, 관리자 전용 화면이다.
// 넓은 화면은 왼쪽 사이드바, 모바일은 아래 메뉴로 옮겨 다닌다. 테마는 다른 화면에서 고른 값을 따르고 여기에는 스위치를 두지 않는다.
export default function ServiceAdminLayout() {
  const { theme } = useHomeTheme()
  const { pathname } = useLocation()
  // 모바일 상세 화면은 아래쪽을 조치 버튼이 쓰고, 목록으로는 위의 뒤로 링크로 돌아간다.
  const memberDetail = useMatch('/admin/members/:id')
  const pageDetail = useMatch('/admin/pages/:id')
  const isDetail = memberDetail !== null || pageDetail !== null
  // 현황의 주소는 다른 모든 메뉴의 앞부분이라, 현황이 아닐 때는 정확히 같은 주소만(end) 고른 것으로 본다.
  // 늘 end 로 두면 끝에 / 가 붙은 /admin/ 에서 현황이 골라지지 않는다.
  const isOverview = useMatch(OVERVIEW_PATH) !== null
  const isExactOnly = (to) => to === OVERVIEW_PATH && !isOverview

  // 들어올 때 한 번 부르고, 강제 종료와 현황의 새로고침(하위 화면이 부른다), 지금 동기화가 끝난 뒤에 다시 부른다. 주기적으로 부르지 않는다.
  // 못 불러왔으면 0 으로 보고 배지만 숨긴다.
  const { data, refresh: refreshIssueCount } = useServiceAdminResource(fetchIssueCount, ISSUE_COUNT_QUERY)
  const issueCount = data?.count ?? 0
  const handleSynced = useCallback(() => refreshIssueCount(), [refreshIssueCount])
  usePageSyncFinish(handleSynced)
  const outletContext = useMemo(() => ({ issueCount, refreshIssueCount }), [issueCount, refreshIssueCount])

  return (
    <div className='serviceAdmin-frame serviceAdminTheme' data-theme={theme}>
      <AuthNotice />
      <div className={`serviceAdmin${isDetail ? ' serviceAdmin--detail' : ''}`}>
        <aside className='serviceAdmin-sidebar'>
          <Link to={OVERVIEW_PATH} className='serviceAdmin-logo'>
            <img src={hubspaceLogo} alt='ListToFind' />
            <span>관리</span>
          </Link>
          <nav className='serviceAdmin-menu' aria-label='서비스 관리 메뉴'>
            {MENU.map(({ to, label, icon }) => (
              <NavLink key={to} to={to} end={isExactOnly(to)} className='serviceAdmin-menuItem'>
                <ServiceAdminIcon name={icon} />
                {label}
                {to === PAGES_PATH && issueCount > 0 && <IssueBadge count={issueCount} />}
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
          <Outlet context={outletContext} />
        </main>

        <nav className='serviceAdmin-bottomMenu' aria-label='서비스 관리 메뉴'>
          {MENU.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={isExactOnly(to)} className='serviceAdmin-bottomMenu__item'>
              <ServiceAdminIcon name={icon} size={20} />
              {label}
              {to === PAGES_PATH && issueCount > 0 && <IssueBadge count={issueCount} compact />}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
