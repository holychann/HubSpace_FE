import './EventItem.css'
import { toast } from 'sonner'
import { formatDate, makeSearchUrl, toSafeHttpUrl } from '../utils/formatStrings'
import { Icon } from '../../../components/icon/Icon'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiDeletePrivate, apiPostPrivate } from '../../../utils/ApiUtil'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import { runWork } from '../../../components/workOverlay/workOverlayStore'
import { toFileNameLabel, UNKNOWN_FILE_NAME } from '../../../utils/fileNameLabel'
import EventQrModal from './EventQrModal'

// 방금 만든 카드의 강조가 사라지는 데 걸리는 시간. EventItem.css의 강조 사라짐 애니메이션 중 가장 긴 것과 맞춘다.
const CREATED_EXIT_MS = 240

export default function EventItem({
  event,
  onEditTitle,
  onDeleted,
  onClosed,
  // 방금 만든 FORM 카드일 때만 조회 항목 이름 배열이 온다. 그 밖에는 null.
  createdSearchColumns = null,
  onDismissCreated,
}) {
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)
  const [isQrOpen, setIsQrOpen] = useState(false)
  // 안내의 '확인'을 누르면 강조가 사라지는 애니메이션을 먼저 보여주고, 끝난 뒤에 강조 상태를 지운다.
  const [isCreatedLeaving, setIsCreatedLeaving] = useState(false)
  // 확인 버튼을 연속으로 눌러도 삭제·종료 요청은 한 번만 보낸다.
  const isDeletingRef = useRef(false)
  const isClosingRef = useRef(false)
  const actionMenuRef = useRef(null)
  const moreButtonRef = useRef(null)
  const navigate = useNavigate()
  const canEditFileEvent = event.eventType === 'FILE' && event.isActive === true
  const fileNameLabel = toFileNameLabel(event.fileName)
  const isJustCreated = event.eventType === 'FORM' && Array.isArray(createdSearchColumns)
  const searchUrl = makeSearchUrl(event.id)
  const safeSearchHref = toSafeHttpUrl(searchUrl)
  const safeFormHref = toSafeHttpUrl(event.formUrl)

  useEffect(() => {
    if (!isActionMenuOpen) return

    const handleClickOutside = (e) => {
      if (!actionMenuRef.current?.contains(e.target)) {
        setIsActionMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsActionMenuOpen(false)
        moreButtonRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isActionMenuOpen])

  const handleDismissCreated = () => {
    if (isCreatedLeaving) return
    setIsCreatedLeaving(true)
    // 카드가 그사이 다시 그려져도 닫기는 마저 끝나야 하므로 타이머를 지우지 않는다.
    setTimeout(() => {
      setIsCreatedLeaving(false)
      onDismissCreated()
    }, CREATED_EXIT_MS)
  }

  const handleMoreClick = () => setIsActionMenuOpen((prev) => !prev)

  const handleEditTitle = () => {
    setIsActionMenuOpen(false)
    onEditTitle(event)
  }

  const handleEditFileEvent = () => {
    setIsActionMenuOpen(false)
    navigate(`/editcsv/${event.id}`)
  }

  const handleCopyUrl = (url) => {
    if (!url) return
    navigator.clipboard
      .writeText(url)
      .then(() => {
        toast.success('링크가 복사되었습니다!')
      })
      .catch((err) => {
        toast.error('복사 실패', { duration: 2000 })
        console.error('복사 실패:', err)
      })
  }

  const handleDeleteClick = () => {
    setIsActionMenuOpen(false)
    setIsDeleteConfirmOpen(true)
  }

  const handleDeleteConfirmClose = () => setIsDeleteConfirmOpen(false)

  // 확인하면 모달을 닫고 진행은 화면 전체 작업 오버레이가 보여준다. 실패하면 다시 시도할 때 확인을 새로 받는다.
  const finishDeleteWithError = (message) => {
    toast.error(message, { duration: 2000 })
    isDeletingRef.current = false
  }

  const handleDelete = async () => {
    if (isDeletingRef.current) return
    isDeletingRef.current = true
    setIsDeleteConfirmOpen(false)

    try {
      const res = await runWork(
        { message: '이벤트를 삭제하고 있어요', detail: event.eventTitle },
        () => apiDeletePrivate(`/v1/events/${event.id}`),
      )
      const isSuccess = res?.isSuccess ?? res?.success ?? false

      if (!isSuccess) {
        finishDeleteWithError(res?.message || '이벤트 삭제에 실패했습니다.')
        return
      }

      toast.success('이벤트가 삭제되었습니다!', {
        duration: 1000,
      })
      onDeleted(event.id)
    } catch (err) {
      console.error('이벤트 삭제 실패:', err)
      finishDeleteWithError(
        err?.response?.data?.message || err?.message || '이벤트 삭제에 실패했습니다.',
      )
    }
  }

  const handleCloseClick = () => {
    setIsActionMenuOpen(false)
    setIsCloseConfirmOpen(true)
  }

  const handleCloseConfirmClose = () => setIsCloseConfirmOpen(false)

  // 확인하면 모달을 닫고 진행은 화면 전체 작업 오버레이가 보여준다. 실패하면 다시 시도할 때 확인을 새로 받는다.
  const finishCloseWithError = (message) => {
    toast.error(message, { duration: 2000 })
    isClosingRef.current = false
  }

  const handleCloseEvent = async () => {
    if (isClosingRef.current) return
    isClosingRef.current = true
    setIsCloseConfirmOpen(false)

    try {
      const res = await runWork(
        { message: '이벤트를 종료하고 있어요', detail: event.eventTitle },
        () => apiPostPrivate(`/v1/events/${event.id}/close`),
      )
      const isSuccess = res?.isSuccess ?? res?.success ?? false

      if (!isSuccess) {
        finishCloseWithError(res?.message || '이벤트 종료에 실패했습니다.')
        return
      }

      toast.success('이벤트가 종료되었습니다!', {
        duration: 1000,
      })
      onClosed(event.id)
    } catch (err) {
      console.error('이벤트 종료 실패:', err)
      finishCloseWithError(
        err?.response?.data?.message || err?.message || '이벤트 종료에 실패했습니다.',
      )
    }
  }

  return (
    <div className={`eventItem ${isJustCreated && isCreatedLeaving ? 'eventItem--createdLeaving' : ''}`}>
      {isJustCreated && <span className='eventItem-createdRing' aria-hidden='true' />}
      <div className='eventItem-header'>
        <div className='eventItem-header__header'>
          <div className='eventItem-title'>
            <div className='eventItem-title__title'>{event.eventTitle}</div>
            <div className='eventItem-title__badges'>
              <Icon
                name={event.isActive === true ? 'dashboard-active' : 'dashboard-disable'}
                height={21}
                // 다크 테마에서 배지 색을 상태별로 덮어쓰려고 상태를 클래스로도 남긴다.
                className={`eventItem-title__status eventItem-title__status--${event.isActive === true ? 'active' : 'inactive'}`}
              />
              <Icon
                name={event.eventType === 'FORM' ? 'dashboard-form' : 'dashboard-csv'}
                height={21}
                className={`eventItem-title__format eventItem-title__format--${event.eventType === 'FORM' ? 'form' : 'file'}`}
              />
            </div>
          </div>
          {event.eventType === 'FILE' && (
            <div className='eventItem-file' title={fileNameLabel ?? UNKNOWN_FILE_NAME}>
              {fileNameLabel ?? UNKNOWN_FILE_NAME}
            </div>
          )}
          <div className='eventItem-info'>
            <div className='eventItem-info__info'>
              <Icon name='dashboard-date' height={12} className='eventItem-info__icon' />
              {formatDate(event.createdAt)}
            </div>
            <div className='eventItem-info__info'>
              <Icon name='dashboard-view' height={10} className='eventItem-info__icon' />
              {`조회 ${event.viewCount}회`}
            </div>
          </div>
        </div>
        <div className='eventItem-actions' ref={actionMenuRef}>
          <button
            ref={moreButtonRef}
            type='button'
            className='eventItem-item__more'
            aria-label={`'${event.eventTitle}' 메뉴`}
            aria-haspopup='menu'
            aria-expanded={isActionMenuOpen}
            onClick={handleMoreClick}
          >
            <Icon name='button-more' width={3} aria-hidden='true' />
          </button>
          {isActionMenuOpen && (
            <div className='eventItem-actionMenu' role='menu'>
              {canEditFileEvent ? (
                <button
                  type='button'
                  role='menuitem'
                  className='eventItem-actionMenu__edit'
                  onClick={handleEditFileEvent}
                >
                  수정
                </button>
              ) : (
                <button
                  type='button'
                  role='menuitem'
                  className='eventItem-actionMenu__edit'
                  onClick={handleEditTitle}
                >
                  이름 수정
                </button>
              )}
              <button
                type='button'
                role='menuitem'
                className='eventItem-actionMenu__edit'
                onClick={handleCloseClick}
              >
                이벤트 종료
              </button>
              <button
                type='button'
                role='menuitem'
                className='eventItem-actionMenu__delete'
                onClick={handleDeleteClick}
              >
                이벤트 삭제
              </button>
            </div>
          )}
        </div>
      </div>
      <div className='eventItem-links'>
        <div className='eventItem-search'>
          <div className='eventItem-link__info'>
            <div className='eventItem-link__title'>조회용 링크</div>
            {safeSearchHref ? (
              <a
                href={safeSearchHref}
                target='_blank'
                rel='noopener noreferrer'
                className='eventItem-link__link eventItem-link__anchor'
                aria-label={`'${event.eventTitle}' 조회용 링크 새 탭에서 열기`}
                title={searchUrl}
              >
                {searchUrl}
              </a>
            ) : (
              <div className='eventItem-link__link'>{searchUrl}</div>
            )}
          </div>
          <div className='eventItem-link__actions'>
            <button
              type='button'
              className='eventItem-link__action eventItem-link__qr'
              aria-label='조회용 링크 QR 코드 보기'
              disabled={!searchUrl}
              onClick={() => setIsQrOpen(true)}
            >
              <Icon name='button-qr-search' height={16} aria-hidden='true' />
            </button>
            <button
              type='button'
              className='eventItem-link__action eventItem-link__copy'
              aria-label='조회용 링크 복사'
              disabled={!searchUrl}
              onClick={() => handleCopyUrl(searchUrl)}
            >
              <Icon name='button-copy-search' height={12} aria-hidden='true' />
            </button>
          </div>
        </div>
        {event.eventType === 'FORM' && (
          <div className='eventItem-apply'>
            <div className='eventItem-link__info'>
              <div className='eventItem-link__title'>폼 링크</div>
              {safeFormHref ? (
                <a
                  href={safeFormHref}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='eventItem-link__link eventItem-link__anchor'
                  aria-label={`'${event.eventTitle}' 폼 링크 새 탭에서 열기`}
                  title={event.formUrl}
                >
                  {event.formUrl}
                </a>
              ) : (
                <div className='eventItem-link__link'>{event.formUrl}</div>
              )}
            </div>
            <div className='eventItem-link__actions'>
              <button
                type='button'
                className='eventItem-link__action eventItem-link__copy'
                aria-label='폼 링크 복사'
                disabled={!event.formUrl}
                onClick={() => handleCopyUrl(event.formUrl)}
              >
                <Icon name='button-copy-form' height={12} aria-hidden='true' />
              </button>
            </div>
            {isJustCreated && (
              <div className='eventItem-createdTip' role='status'>
                <div className='eventItem-createdTip__copy'>
                  <div className='eventItem-createdTip__title'>신청서는 자유롭게 고쳐도 돼요</div>
                  <div className='eventItem-createdTip__description'>
                    {createdSearchColumns.map((column) => `‘${column}’`).join(', ')} 질문의{' '}
                    <span className='eventItem-createdTip__keep'>이름만 그대로 두세요.</span>
                  </div>
                </div>
                <button
                  type='button'
                  className='eventItem-createdTip__confirm'
                  onClick={handleDismissCreated}
                >
                  확인
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        title='이벤트를 삭제할까요?'
        description={
          <>
            ‘<strong>{event.eventTitle}</strong>’ 이벤트가 삭제됩니다. 삭제 후에는 되돌릴 수
            없습니다.
          </>
        }
        confirmText='삭제'
        onConfirm={handleDelete}
        onClose={handleDeleteConfirmClose}
        variant='danger'
      />

      <ConfirmModal
        isOpen={isCloseConfirmOpen}
        title='이벤트를 종료할까요?'
        description={
          <>
            ‘<strong>{event.eventTitle}</strong>’
            <br />
            조회 링크가 닫히며, 다시 열 수 없습니다.
          </>
        }
        confirmText='종료'
        onConfirm={handleCloseEvent}
        onClose={handleCloseConfirmClose}
      />

      <EventQrModal
        isOpen={isQrOpen}
        eventTitle={event.eventTitle}
        url={searchUrl}
        onCopy={() => handleCopyUrl(searchUrl)}
        onClose={() => setIsQrOpen(false)}
      />
    </div>
  )
}
