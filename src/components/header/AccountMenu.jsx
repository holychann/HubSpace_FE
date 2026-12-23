import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Skeleton from '../skeleton/Skeleton'
import ThemeSwitch from '../themeSwitch/ThemeSwitch'
import { useUserProfile } from './apis/fetchUserInfo'
import { logout } from '../../apis/ApiClient'

// 로그인 상태의 헤더 오른쪽 끝. 닉네임을 누르면 '내 대시보드'·'종료된 이벤트'·'로그아웃' 메뉴가 열린다.
// 서비스 관리자에게만 이동 항목 맨 위에 '서비스 관리'를 더한다.
// 지금 보고 있는 화면으로 가는 항목은 숨기고, 닉네임을 불러오는 동안은 스켈레톤을 둔다.
// onThemeChange 가 있으면 맨 위에 화면 테마 스위치를 둔다. 테마를 골라도 메뉴는 닫지 않아 바뀐 화면을 바로 본다.
export default function AccountMenu({ themePreference, onThemeChange }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { nickname, isAdmin, status } = useUserProfile()
  const [isOpen, setIsOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const menuId = useId()
  const label = `${nickname || '사용자'}님`

  // 바깥을 누르거나 ESC 를 누르면 닫는다. ESC 로 닫으면 포커스를 닉네임 버튼으로 돌려준다.
  useEffect(() => {
    if (!isOpen) return undefined

    const handlePointerDown = (e) => {
      if (!containerRef.current?.contains(e.target)) setIsOpen(false)
    }
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return
      setIsOpen(false)
      triggerRef.current?.focus()
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const handleLogout = async () => {
    if (isLoggingOut) return

    setIsLoggingOut(true)
    await logout()
    setIsLoggingOut(false)
    setIsOpen(false)
    toast.success('로그아웃되었습니다!')
    navigate('/')
  }

  // 닉네임이 저장돼 있으면 관리자 여부를 다시 조회하는 동안에도 닉네임을 그대로 보여 준다.
  if (!nickname && status === 'loading') {
    return (
      <span className='site-header__nickname'>
        <Skeleton width={72} height={14} />
      </span>
    )
  }

  return (
    <div className='site-header__account' ref={containerRef}>
      <button
        type='button'
        ref={triggerRef}
        className='site-header__link site-header__link--account site-header__accountButton'
        title={label}
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <span className='site-header__accountName'>{label}</span>
      </button>
      {isOpen && (
        <div className='site-header__menu' id={menuId}>
          {onThemeChange && (
            <div className='site-header__menuTheme'>
              <span className='site-header__menuLabel' aria-hidden='true'>
                테마
              </span>
              <ThemeSwitch
                className='site-header__themeSwitch'
                preference={themePreference}
                onChange={onThemeChange}
              />
            </div>
          )}
          {isAdmin === true && (
            <Link
              to='/admin'
              className='site-header__menuItem site-header__menuItem--serviceAdmin'
              onClick={() => setIsOpen(false)}
            >
              서비스 관리
            </Link>
          )}
          {pathname !== '/dashboard' && (
            <Link to='/dashboard' className='site-header__menuItem' onClick={() => setIsOpen(false)}>
              내 대시보드
            </Link>
          )}
          {pathname !== '/dashboard/closed' && (
            <Link to='/dashboard/closed' className='site-header__menuItem' onClick={() => setIsOpen(false)}>
              종료된 페이지
            </Link>
          )}
          <button
            type='button'
            className='site-header__menuItem'
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? '로그아웃 중...' : '로그아웃'}
          </button>
        </div>
      )}
    </div>
  )
}
