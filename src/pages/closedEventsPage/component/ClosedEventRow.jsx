import './ClosedEventRow.css'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '../../../components/icon/Icon'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import { runWork } from '../../../components/workOverlay/workOverlayStore'
import { apiDeletePrivate, apiPostPrivate } from '../../../utils/ApiUtil'
import { invalidateEventListCache } from '../../../utils/eventListCache'
import { toFileNameLabel, UNKNOWN_FILE_NAME } from '../../../utils/fileNameLabel'
import { formatDuration, formatEndDate } from '../utils/closedEventDate'
import { getRestoreBlockedReason, getRestoreNotice, toRestoreFailure } from '../utils/closedEventRestore'

// 종료 시각이나 기간을 알 수 없을 때 칸을 비워 두지 않고 보여주는 값
const EMPTY_VALUE = '-'

// 메뉴를 아래로 펼치는 데 필요한 높이: 메뉴와 간격(최대 114px) + 화면 아래 고정 푸터(최대 52px)
const MENU_SPACE_BELOW_PX = 166

export default function ClosedEventRow({ event, onRemove, onUpdate }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isMenuAbove, setIsMenuAbove] = useState(false)
  const [isRestoreConfirmOpen, setIsRestoreConfirmOpen] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  // 확인 버튼을 연속으로 눌러도 요청은 한 번만 보내고, 복구와 삭제가 함께 나가지 않게 한다.
  const isWorkingRef = useRef(false)
  const actionsRef = useRef(null)
  const moreButtonRef = useRef(null)

  const isForm = event.eventType === 'FORM'
  const endDate = formatEndDate(event.closedAt)
  const duration = formatDuration(event.createdAt, event.closedAt)
  const fileNameLabel = isForm ? null : (toFileNameLabel(event.fileName) ?? UNKNOWN_FILE_NAME)
  const viewCount = Number(event.viewCount ?? 0).toLocaleString('ko-KR')
  const restoreBlockedReason = getRestoreBlockedReason(event)

  useEffect(() => {
    if (!isMenuOpen) return

    const handleClickOutside = (e) => {
      if (!actionsRef.current?.contains(e.target)) setIsMenuOpen(false)
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false)
        moreButtonRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  // 화면 아래쪽 행은 펼친 메뉴가 고정 푸터에 가려 누를 수 없으므로 위로 펼친다.
  const handleMoreClick = () => {
    const spaceBelow = window.innerHeight - moreButtonRef.current.getBoundingClientRect().bottom
    setIsMenuAbove(spaceBelow < MENU_SPACE_BELOW_PX)
    setIsMenuOpen((open) => !open)
  }

  // 누른 메뉴 항목은 메뉴와 함께 사라지므로, 확인 모달이 닫힐 때 돌아올 자리로 더보기 버튼에 먼저 포커스를 둔다.
  const handleRestoreClick = () => {
    moreButtonRef.current?.focus()
    setIsMenuOpen(false)
    setIsRestoreConfirmOpen(true)
  }

  const handleDeleteClick = () => {
    moreButtonRef.current?.focus()
    setIsMenuOpen(false)
    setIsDeleteConfirmOpen(true)
  }

  // 확인하면 모달을 닫고 진행은 화면 전체 작업 오버레이가 보여준다. 실패하면 다시 시도할 때 확인을 새로 받는다.
  const finishWithError = (message) => {
    toast.error(message, { duration: 2000 })
    isWorkingRef.current = false
  }

  // 목록을 읽은 뒤 기한이 지났거나 관리자가 종료했거나 삭제된 페이지면 행도 서버 상태에 맞춘다.
  const finishRestoreWithError = (body, requestErrorMessage) => {
    const { message, isMissing, rowPatch } = toRestoreFailure(body, requestErrorMessage)
    finishWithError(message)
    if (isMissing) onRemove(event.id)
    else if (rowPatch) onUpdate(event.id, rowPatch)
  }

  const handleRestore = async () => {
    if (isWorkingRef.current) return
    isWorkingRef.current = true
    setIsRestoreConfirmOpen(false)

    try {
      const res = await runWork(
        { message: '페이지를 복구하고 있어요', detail: event.eventTitle },
        () => apiPostPrivate(`/v1/events/${event.id}/restore`),
      )
      const isSuccess = res?.isSuccess ?? res?.success ?? false

      if (!isSuccess) {
        finishRestoreWithError(res)
        return
      }

      // 대시보드로 가면 캐시된 목록 대신 복구한 페이지가 들어 있는 목록을 다시 읽게 한다.
      invalidateEventListCache()
      toast.success('페이지가 복구되었습니다!', { duration: 2000 })
      onRemove(event.id)
    } catch (err) {
      console.error('이벤트 복구 실패:', err)
      // 시간 초과·네트워크 오류·502 처럼 응답만 못 받고 서버에서는 복구됐을 수 있어, 대시보드가 목록을 다시 읽게 한다.
      invalidateEventListCache()
      finishRestoreWithError(err?.response?.data, err?.message)
    }
  }

  const handleDelete = async () => {
    if (isWorkingRef.current) return
    isWorkingRef.current = true
    setIsDeleteConfirmOpen(false)

    try {
      const res = await runWork(
        { message: '페이지를 삭제하고 있어요', detail: event.eventTitle },
        () => apiDeletePrivate(`/v1/events/${event.id}`),
      )
      const isSuccess = res?.isSuccess ?? res?.success ?? false

      if (!isSuccess) {
        finishWithError(res?.message || '페이지 삭제에 실패했습니다.')
        return
      }

      toast.success('페이지가 삭제되었습니다!', { duration: 1000 })
      onRemove(event.id)
    } catch (err) {
      console.error('이벤트 삭제 실패:', err)
      finishWithError(err?.response?.data?.message || err?.message || '페이지 삭제에 실패했습니다.')
    }
  }

  return (
    <tr className='closedEvent'>
      <td className='closedEvent-end'>
        {endDate ? (
          <>
            <span className='closedEvent-end__date'>{endDate.monthDay}</span>
            <span className='closedEvent-end__year'>{endDate.year}</span>
          </>
        ) : (
          <span className='closedEvent-end__date'>{EMPTY_VALUE}</span>
        )}
      </td>
      <td className='closedEvent-event'>
        <div className='closedEvent-event__title' title={event.eventTitle}>
          {event.eventTitle}
        </div>
        {fileNameLabel && (
          <div className='closedEvent-event__file' title={fileNameLabel}>
            {fileNameLabel}
          </div>
        )}
      </td>
      <td className='closedEvent-type'>
        <span className={`closedEvent-type__dot closedEvent-type__dot--${isForm ? 'form' : 'file'}`} aria-hidden='true' />
        {isForm ? '구글 폼' : '파일'}
      </td>
      <td className='closedEvent-duration'>
        <span className='closedEvent-duration__days'>{duration ? `${duration.days}일` : EMPTY_VALUE}</span>
        {duration && <span className='closedEvent-duration__range'>{duration.range}</span>}
      </td>
      <td className='closedEvent-views'>
        {/* 데스크탑은 표 머리글이 '조회 수'를 알려 주고, 머리글이 없는 모바일에서만 앞말을 보인다. */}
        <span className='closedEvent-views__label'>조회 </span>
        {viewCount}
      </td>
      <td className='closedEvent-actions'>
        <div className='closedEvent-actions__inner' ref={actionsRef}>
          <button
            ref={moreButtonRef}
            type='button'
            className='closedEvent-actions__more'
            aria-label={`'${event.eventTitle}' 메뉴`}
            aria-haspopup='menu'
            aria-expanded={isMenuOpen}
            onClick={handleMoreClick}
          >
            <Icon name='button-more' width={3} aria-hidden='true' />
          </button>
          {isMenuOpen && (
            <div className={`closedEvent-menu${isMenuAbove ? ' closedEvent-menu--above' : ''}`} role='menu'>
              <button
                type='button'
                role='menuitem'
                className='closedEvent-menu__item'
                disabled={restoreBlockedReason !== null}
                onClick={handleRestoreClick}
              >
                <span className='closedEvent-menu__label'>페이지 복구</span>
                {restoreBlockedReason && (
                  <span className='closedEvent-menu__reason'>{restoreBlockedReason}</span>
                )}
              </button>
              <button
                type='button'
                role='menuitem'
                className='closedEvent-menu__item closedEvent-menu__item--danger'
                onClick={handleDeleteClick}
              >
                페이지 삭제
              </button>
            </div>
          )}
        </div>
        <ConfirmModal
          isOpen={isRestoreConfirmOpen}
          title='페이지를 복구할까요?'
          description={
            <>
              ‘<strong>{event.eventTitle}</strong>’
              <br />
              {getRestoreNotice(event.activeUntil)}
            </>
          }
          confirmText='복구'
          onConfirm={handleRestore}
          onClose={() => setIsRestoreConfirmOpen(false)}
        />
        <ConfirmModal
          isOpen={isDeleteConfirmOpen}
          title='페이지를 삭제할까요?'
          description={
            <>
              ‘<strong>{event.eventTitle}</strong>’ 페이지가 삭제됩니다. 삭제 후에는 되돌릴 수 없습니다.
            </>
          }
          confirmText='삭제'
          onConfirm={handleDelete}
          onClose={() => setIsDeleteConfirmOpen(false)}
          variant='danger'
        />
      </td>
    </tr>
  )
}
