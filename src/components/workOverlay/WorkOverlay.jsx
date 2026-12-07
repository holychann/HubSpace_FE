import './WorkOverlay.css'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import LoadingSpinner from '../loadingSpinner/LoadingSpinner'
import { SLOW_NOTICE, workOverlay } from './workOverlayStore'

// 스크롤을 움직이거나 포커스를 옮기는 키. 새로고침(Cmd+R) 같은 브라우저 단축키는 막지 않는다.
const BLOCKED_KEYS = new Set([
  'Tab',
  ' ',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
])

const preventDefault = (e) => e.preventDefault()

// runWork 로 시작한 작업이 끝날 때까지 화면 전체를 막는다. App 에 한 번만 둔다.
// 막기는 작업을 시작하는 즉시 하고, 화면은 0.3초가 지나야 보인다(시간 규칙은 workOverlayStore).
export default function WorkOverlay() {
  const { active, visible, slow, message, detail } = useSyncExternalStore(
    workOverlay.subscribe,
    workOverlay.getState,
  )
  const overlayRef = useRef(null)

  useEffect(() => {
    if (!active) return undefined

    const overlay = overlayRef.current
    const root = document.getElementById('root')
    const previousFocus = document.activeElement

    // 앱 전체를 클릭·탭 이동·화면 낭독기에서 빼고, 포커스는 오버레이에 둔다.
    if (root) root.inert = true
    overlay.focus({ preventScroll: true })

    // 스크롤바를 숨기면 화면이 옆으로 밀리므로, 스크롤을 일으키는 입력만 막는다.
    const handleKeyDown = (e) => {
      if (BLOCKED_KEYS.has(e.key)) e.preventDefault()
    }
    overlay.addEventListener('wheel', preventDefault, { passive: false })
    overlay.addEventListener('touchmove', preventDefault, { passive: false })
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      overlay.removeEventListener('wheel', preventDefault)
      overlay.removeEventListener('touchmove', preventDefault)
      document.removeEventListener('keydown', handleKeyDown, true)
      if (root) root.inert = false
      // 삭제된 카드처럼 원래 요소가 사라졌으면 되돌리지 않는다.
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [active])

  if (!active) return null

  return createPortal(
    <div
      ref={overlayRef}
      className='workOverlay'
      data-visible={visible ? 'true' : 'false'}
      role='status'
      aria-live='polite'
      aria-busy='true'
      tabIndex={-1}
    >
      <LoadingSpinner size={48} color='currentColor' className='workOverlay__spinner' />
      <p className='workOverlay__message'>{message}</p>
      {detail && (
        <p className='workOverlay__detail' title={detail}>
          {detail}
        </p>
      )}
      {slow && <p className='workOverlay__slow'>{SLOW_NOTICE}</p>}
    </div>,
    document.body,
  )
}
