import './EventItem.css'
import { toast } from 'sonner'
import { getCloseSummaryItems, getEventMetaItems, makeSearchUrl, toSafeHttpUrl } from '../utils/formatStrings'
import { Icon } from '../../../components/icon/Icon'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiPostPrivate } from '../../../utils/ApiUtil'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import SheetSyncNotice from '../../../components/sheetSync/SheetSyncNotice'
import SheetSyncRow from '../../../components/sheetSync/SheetSyncRow'
import { runWork } from '../../../components/workOverlay/workOverlayStore'
import { toFileNameLabel, UNKNOWN_FILE_NAME } from '../../../utils/fileNameLabel'
import { SHEET_CREATED_COPY, SHEET_PREVIEW_COPY } from '../../../utils/sheetCopy'
import EventQrModal from './EventQrModal'

// 방금 만든 카드의 강조가 사라지는 데 걸리는 시간. EventItem.css의 강조 사라짐 애니메이션 중 가장 긴 것과 맞춘다.
const CREATED_EXIT_MS = 240

// 종료 알림은 '목록 보기'를 누를 시간이 있도록 기본(2초)보다 오래 보여준다.
const CLOSED_TOAST_MS = 5000

// 유형마다 다른 배지와 상세정보 화면
const EVENT_TYPES = {
  form: { icon: 'dashboard-form', detailPath: '/editform' },
  file: { icon: 'dashboard-csv', detailPath: '/editcsv' },
  sheet: { icon: 'dashboard-sheet', detailPath: '/editsheet' },
}

// 시트로 만든 페이지도 eventType 은 FILE 이다.
const getEventTypeName = ({ eventType, sheetSpreadsheetId }) => {
  if (sheetSpreadsheetId) return 'sheet'
  return eventType === 'FORM' ? 'form' : 'file'
}

// 링크 상자의 왼쪽. 데스크톱은 라벨 아래 주소를, 모바일(767px 이하)은 주소 없이 라벨 한 줄을 보여준다.
// 여는 링크는 하나만 두고 안의 내용만 CSS 로 바꿔, 키보드 포커스와 화면 낭독기에 같은 링크가 두 번 나오지 않게 한다.
function EventLinkInfo({ label, url, href, eventTitle }) {
  const content = (
    <>
      <span className='eventItem-link__url'>{url}</span>
      <span className='eventItem-link__label'>
        {label}
        {href && <Icon name='button-external' width={13} height={13} aria-hidden='true' />}
      </span>
    </>
  )

  return (
    <div className='eventItem-link__info'>
      <div className='eventItem-link__title'>{label}</div>
      {href ? (
        <a
          href={href}
          target='_blank'
          rel='noopener noreferrer'
          className='eventItem-link__link eventItem-link__anchor'
          aria-label={`'${eventTitle}' ${label} 새 탭에서 열기`}
          title={url}
        >
          {content}
        </a>
      ) : (
        <div className='eventItem-link__link'>{content}</div>
      )}
    </div>
  )
}

// 방금 만든 카드의 안내 말풍선. 폼은 폼 링크, 시트는 '시트 내용 반영' 버튼을 가리킨다.
function CreatedTip({ typeName, title, description, onConfirm }) {
  return (
    <div className={`eventItem-createdTip eventItem-createdTip--${typeName}`} role='status'>
      <div className='eventItem-createdTip__copy'>
        <div className='eventItem-createdTip__title'>{title}</div>
        <div className='eventItem-createdTip__description'>{description}</div>
      </div>
      <button type='button' className='eventItem-createdTip__confirm' onClick={onConfirm}>
        확인
      </button>
    </div>
  )
}

export default function EventItem({
  event,
  onClosed,
  // 방금 만든 카드일 때만 만들기 화면이 넘긴 값이 온다. 폼은 searchColumns(조회 항목 이름)를 말풍선에 쓴다. 그 밖에는 null.
  created = null,
  onDismissCreated,
}) {
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false)
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)
  const [isQrOpen, setIsQrOpen] = useState(false)
  // 안내의 '확인'을 누르면 강조가 사라지는 애니메이션을 먼저 보여주고, 끝난 뒤에 강조 상태를 지운다.
  const [isCreatedLeaving, setIsCreatedLeaving] = useState(false)
  // 확인 버튼을 연속으로 눌러도 종료 요청은 한 번만 보낸다.
  const isClosingRef = useRef(false)
  const actionMenuRef = useRef(null)
  const moreButtonRef = useRef(null)
  const navigate = useNavigate()
  const typeName = getEventTypeName(event)
  const isSheet = typeName === 'sheet'
  const fileNameLabel = toFileNameLabel(event.fileName)
  const isJustCreated = created !== null
  const searchUrl = makeSearchUrl(event.id)
  const safeSearchHref = toSafeHttpUrl(searchUrl)
  const safeFormHref = toSafeHttpUrl(event.formUrl)
  const metaItems = getEventMetaItems(event)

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

  const handleOpenDetail = () => {
    setIsActionMenuOpen(false)
    navigate(`${EVENT_TYPES[typeName].detailPath}/${event.id}`)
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
        { message: '페이지를 종료하고 있어요', detail: event.eventTitle },
        () => apiPostPrivate(`/v1/events/${event.id}/close`),
      )
      const isSuccess = res?.isSuccess ?? res?.success ?? false

      if (!isSuccess) {
        finishCloseWithError(res?.message || '페이지 종료에 실패했습니다.')
        return
      }

      // 복구와 삭제는 종료된 페이지 목록에서만 할 수 있어, 그 목록으로 가는 길을 함께 보여준다.
      toast.success('페이지가 종료되었습니다!', {
        duration: CLOSED_TOAST_MS,
        action: { label: '목록 보기', onClick: () => navigate('/dashboard/closed') },
      })
      onClosed(event.id)
    } catch (err) {
      console.error('이벤트 종료 실패:', err)
      finishCloseWithError(
        err?.response?.data?.message || err?.message || '페이지 종료에 실패했습니다.',
      )
    }
  }

  return (
    <div className={`eventItem ${isJustCreated && isCreatedLeaving ? 'eventItem--createdLeaving' : ''}`}>
      {isJustCreated && (
        <span className={`eventItem-createdRing eventItem-createdRing--${typeName}`} aria-hidden='true' />
      )}
      <div className='eventItem-header'>
        <div className='eventItem-header__header'>
          <div className='eventItem-title'>
            <Icon
              name={EVENT_TYPES[typeName].icon}
              height={21}
              // 다크 테마에서 배지 색을 유형별로 덮어쓰려고 유형을 클래스로도 남긴다.
              className={`eventItem-title__format eventItem-title__format--${typeName}`}
            />
            <div className='eventItem-title__title'>{event.eventTitle}</div>
          </div>
          {isSheet && (
            <div
              className='eventItem-file eventItem-file--sheet'
              title={SHEET_PREVIEW_COPY.source(event.fileName, event.sheetTabName)}
            >
              <span className='eventItem-file__sheetName'>{event.fileName}</span>
              <span className='eventItem-file__slash'>/</span>
              <span className='eventItem-file__tabName'>{event.sheetTabName}</span>
            </div>
          )}
          {event.eventType === 'FILE' && !isSheet && (
            <div className='eventItem-file' title={fileNameLabel ?? UNKNOWN_FILE_NAME}>
              {fileNameLabel ?? UNKNOWN_FILE_NAME}
            </div>
          )}
          <div className='eventItem-info'>
            {metaItems.map((item) => (
              <div
                key={item.key}
                className={`eventItem-info__info${item.isSoon ? ' eventItem-info__info--soon' : ''}`}
              >
                {item.text}
              </div>
            ))}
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
              <button
                type='button'
                role='menuitem'
                className='eventItem-actionMenu__edit'
                onClick={handleOpenDetail}
              >
                상세정보/수정
              </button>
              <button
                type='button'
                role='menuitem'
                className='eventItem-actionMenu__edit'
                onClick={handleCloseClick}
              >
                페이지 종료
              </button>
            </div>
          )}
        </div>
      </div>
      <div className='eventItem-links'>
        <div className='eventItem-search'>
          <EventLinkInfo
            label='조회용 링크'
            url={searchUrl}
            href={safeSearchHref}
            eventTitle={event.eventTitle}
          />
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
            <EventLinkInfo
              label='폼 링크'
              url={event.formUrl}
              href={safeFormHref}
              eventTitle={event.eventTitle}
            />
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
              <CreatedTip
                typeName={typeName}
                title='신청서는 자유롭게 고쳐도 돼요'
                description={
                  <>
                    {created.searchColumns.map((column) => `‘${column}’`).join(', ')} 질문의{' '}
                    <span className='eventItem-createdTip__keep'>이름만 그대로 두세요.</span>
                  </>
                }
                onConfirm={handleDismissCreated}
              />
            )}
          </div>
        )}
      </div>

      {isSheet && (
        <div className='eventItem-sheet'>
          {/* 안내대로 버튼을 눌렀으면 말풍선을 닫아, 아래에 생기는 반영 결과와 겹치지 않게 한다. */}
          <SheetSyncRow event={event} onSync={isJustCreated ? handleDismissCreated : undefined} />
          <SheetSyncNotice event={event} />
        </div>
      )}
      {isSheet && isJustCreated && (
        <CreatedTip typeName={typeName} {...SHEET_CREATED_COPY} onConfirm={handleDismissCreated} />
      )}

      <ConfirmModal
        isOpen={isCloseConfirmOpen}
        title='페이지를 종료할까요?'
        description={<strong>{event.eventTitle}</strong>}
        summaryItems={getCloseSummaryItems(event.activeUntil)}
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
