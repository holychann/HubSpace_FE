import './EventTitleEditModal.css'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { apiPatchPrivate } from '../../../utils/ApiUtil'
import { runWork, workOverlay } from '../../../components/workOverlay/workOverlayStore'

export default function EventTitleEditModal({ event, onClose, onUpdated }) {
  const [eventTitle, setEventTitle] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inputRef = useRef(null)
  const isOverlayVisible = useSyncExternalStore(
    workOverlay.subscribe,
    () => workOverlay.getState().visible,
  )

  useEffect(() => {
    if (!event) return
    setEventTitle(event.eventTitle ?? '')
  }, [event])

  useEffect(() => {
    if (!event || isSubmitting) return

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [event, isSubmitting, onClose])

  // 바꾸는 동안 오버레이가 보이기 시작하면 모달을 숨긴다. 보이기 전(0.3초)에는 #root 의 inert 가 이미 막고 있으므로
  // 그대로 두어, 금방 실패한 작업에서 모달이 사라졌다 다시 뜨지 않게 한다.
  // 컴포넌트는 남아 있어 입력한 이름이 유지된다.
  if (!event || (isSubmitting && isOverlayVisible)) return null

  const trimmedTitle = eventTitle.trim()
  const isValid = trimmedTitle.length > 0 && trimmedTitle !== event.eventTitle

  const handleClose = () => {
    if (!isSubmitting) {
      onClose()
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isValid || isSubmitting) return

    try {
      setIsSubmitting(true)
      const res = await runWork(
        { message: '이벤트 이름을 바꾸고 있어요', detail: trimmedTitle },
        () => apiPatchPrivate(`/v1/events/${event.id}/title`, { eventTitle: trimmedTitle }),
      )
      const isSuccess = res?.isSuccess ?? res?.success ?? true

      if (!isSuccess) {
        toast.error(res?.message || '이벤트 이름 수정에 실패했습니다.', { duration: 2000 })
        inputRef.current?.focus()
        return
      }

      onUpdated(event.id, trimmedTitle)
      toast.success('이벤트 이름이 수정되었습니다!')
      onClose()
    } catch (err) {
      const message =
        err?.response?.data?.message || err?.message || '이벤트 이름 수정에 실패했습니다.'
      toast.error(message, { duration: 2000 })
      console.error('이벤트 이름 수정 실패:', err)
      // 모달이 숨지 않았으면 autoFocus 가 다시 돌지 않으므로 입력칸으로 직접 돌려보낸다.
      inputRef.current?.focus()
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className='editTitleModal-overlay' onClick={handleClose}>
      <div
        className='editTitleModal-content'
        role='dialog'
        aria-modal='true'
        aria-labelledby='editTitleModal-title'
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type='button'
          className='editTitleModal-close'
          aria-label='닫기'
          onClick={handleClose}
        >
          ✕
        </button>

        <div className='editTitleModal-header'>
          <div id='editTitleModal-title' className='editTitleModal-header__title'>
            이름 수정
          </div>
          <div className='editTitleModal-header__info'>새로운 이벤트 이름을 입력해주세요.</div>
        </div>

        <form className='editTitleModal-form' onSubmit={handleSubmit}>
          <input
            id='editTitleModal-input'
            className='editTitleModal-input'
            aria-label='이벤트 이름'
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            placeholder='이벤트 이름을 입력하세요.'
            ref={inputRef}
            autoFocus
          />

          <div className='editTitleModal-actions'>
            <button
              type='button'
              className='editTitleModal-button editTitleModal-button--cancel'
              onClick={handleClose}
            >
              취소
            </button>
            <button
              type='submit'
              className='editTitleModal-button editTitleModal-button--submit'
              disabled={!isValid}
            >
              수정
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
