import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useHomeTheme } from '../../pages/homePage/utils/homeTheme'
import './ServiceAdminModal.css'

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)'

// 입력을 받는 서비스 관리 확인 모달. 공용 ConfirmModal 은 버튼만 있는 모달이라 폭과 포커스 규칙이 다르다.
// 여는 쪽이 필요할 때만 그린다. 그래서 다시 열면 입력이 비어 있다.
// 되돌릴 수 없는 조치가 있어 Enter 로는 보내지 않는다(form 을 쓰지 않는다).
export default function ServiceAdminModal({
  title,
  description,
  confirmText,
  processingText,
  tone = 'primary',
  canConfirm,
  isProcessing,
  errorMessage,
  onConfirm,
  onClose,
  children,
}) {
  const { theme } = useHomeTheme()
  const titleId = useId()
  const descriptionId = useId()
  const contentRef = useRef(null)

  // 열리면 첫 입력칸(사유)에 포커스를 두고, 닫히면 연 버튼으로 돌려준다.
  useEffect(() => {
    const previousFocus = document.activeElement
    contentRef.current.querySelector('textarea, input')?.focus()

    return () => {
      if (previousFocus && previousFocus !== document.body && previousFocus.isConnected) {
        previousFocus.focus()
      }
    }
  }, [])

  // 요청 중에는 입력과 버튼이 모두 잠기므로 포커스가 모달 밖으로 빠지지 않게 본문에 두고,
  // 실패해 다시 열리면 누르던 버튼으로 돌려준다.
  const pressedRef = useRef(null)
  useEffect(() => {
    if (isProcessing) contentRef.current.focus()
    else if (pressedRef.current) pressedRef.current.focus()
  }, [isProcessing])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        // 한글을 조합하는 중의 ESC 는 조합을 끝내는 키다.
        if (!isProcessing && !e.isComposing) onClose()
        return
      }
      if (e.key !== 'Tab') return

      const focusable = Array.from(contentRef.current.querySelectorAll(FOCUSABLE))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const { activeElement } = document
      // 본문 자체에 포커스가 있으면(요청 중) 안에 있는 것으로 보지 않는다.
      const isInside = focusable.includes(activeElement)

      if (!first) {
        e.preventDefault()
      } else if (e.shiftKey ? activeElement === first || !isInside : activeElement === last || !isInside) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isProcessing, onClose])

  const handleConfirm = (e) => {
    pressedRef.current = e.currentTarget
    onConfirm()
  }

  // 글자를 끌어서 고르다가 바깥에서 놓아도 닫히지 않게, 바깥에서 누르기 시작한 경우에만 닫는다.
  const handleOverlayMouseDown = (e) => {
    if (e.target !== e.currentTarget) return
    // 브라우저가 누른 자리로 포커스를 옮기면 연 버튼으로 돌려준 포커스가 사라진다.
    e.preventDefault()
    if (!isProcessing) onClose()
  }

  return createPortal(
    <div
      className='serviceAdminModal-overlay serviceAdminTheme'
      data-theme={theme}
      onMouseDown={handleOverlayMouseDown}
    >
      <div
        ref={contentRef}
        className='serviceAdminModal'
        role='dialog'
        aria-modal='true'
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={isProcessing}
        tabIndex={-1}
      >
        <div className='serviceAdminModal-header'>
          <h2 id={titleId} className='serviceAdminModal-title'>
            {title}
          </h2>
          <p id={descriptionId} className='serviceAdminModal-description'>
            {description}
          </p>
        </div>

        {children}

        {errorMessage && (
          <p className='serviceAdminModal-error' role='alert'>
            {errorMessage}
          </p>
        )}

        <div className='serviceAdminModal-actions'>
          <button
            type='button'
            className='serviceAdmin-button serviceAdminModal-button'
            onClick={onClose}
            disabled={isProcessing}
          >
            취소
          </button>
          <button
            type='button'
            className={`serviceAdmin-button serviceAdminModal-button serviceAdminModal-button--${tone}`}
            onClick={handleConfirm}
            disabled={!canConfirm || isProcessing}
          >
            <span aria-live='polite'>{isProcessing ? processingText : confirmText}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
