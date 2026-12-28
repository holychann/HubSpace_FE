import './sheetSync.css'
import { useLocation } from 'react-router-dom'
import ChevronIcon from '../../assets/create/create-chevron.svg?react'
import ReloadIcon from '../../assets/create/create-reload.svg?react'
import CloseIcon from '../../assets/dashboard/sheet-sync-close.svg?react'
import ErrorIcon from '../../assets/dashboard/sheet-sync-error.svg?react'
import IssuesIcon from '../../assets/dashboard/sheet-sync-issues.svg?react'
import SuccessIcon from '../../assets/dashboard/sheet-sync-success.svg?react'
import UnknownIcon from '../../assets/dashboard/sheet-sync-unknown.svg?react'
import { requestGoogleConsent } from '../../utils/googleConsent'
import { GOOGLE_PERMISSION_LINK, SHEET_SYNC_COPY } from '../../utils/sheetCopy'
import { useSheetSync } from './useSheetSync'

const Spinner = () => <span className='sheetSyncNotice__spinner' aria-hidden='true' />

const TONE_ICONS = {
  progress: Spinner,
  success: SuccessIcon,
  issues: IssuesIcon,
  error: ErrorIcon,
  unknown: UnknownIcon,
}

const LINKS = {
  googlePermission: {
    text: GOOGLE_PERMISSION_LINK,
    icon: <ChevronIcon className='sheetSyncNotice__chevron' aria-hidden='true' />,
  },
  refresh: { text: SHEET_SYNC_COPY.conflict.refresh, icon: <ReloadIcon aria-hidden='true' /> },
  check: { text: SHEET_SYNC_COPY.unknown.check, icon: <ReloadIcon aria-hidden='true' /> },
  checking: { text: SHEET_SYNC_COPY.unknown.checking, icon: <Spinner /> },
}

// 안내 하나. children 은 오른쪽(모바일은 아래)에 두는 링크와 닫기다.
function NoticeBlock({ tone, title, lines, children }) {
  const ToneIcon = TONE_ICONS[tone]

  return (
    <div className={`sheetSyncNotice sheetSyncNotice--${tone}`}>
      <span className='sheetSyncNotice__icon'>
        <ToneIcon aria-hidden='true' />
      </span>
      <div className='sheetSyncNotice__text' role={tone === 'error' ? 'alert' : undefined}>
        <div className='sheetSyncNotice__title'>{title}</div>
        {lines.map(({ text, strong }, index) => (
          <span key={index} className='sheetSyncNotice__line'>
            {/* 모바일에서 두 문장을 이어 적을 때의 띄어쓰기 */}
            {index > 0 && ' '}
            {strong && <strong className='sheetSyncNotice__strong'>{strong}</strong>}
            {strong ? text.slice(strong.length) : text}
          </span>
        ))}
      </div>
      {children}
    </div>
  )
}

/** 시트 내용 반영의 결과와 이어 할 일. 카드 안에서 SheetSyncRow 바로 아래에 둔다. */
export default function SheetSyncNotice({ event }) {
  const { notice, announcement, announcementId, check, dismiss, refresh } = useSheetSync(event)
  const { pathname } = useLocation()

  // 허용하고 돌아오면 이 화면에 다시 온다. 반영은 저절로 다시 하지 않는다.
  const grantPermission = () => requestGoogleConsent({}, pathname)
  const linkActions = { googlePermission: grantPermission, refresh, check }

  return (
    <>
      {/* 상태가 바뀔 때 화면 낭독기가 한 번 읽도록 늘 둔다. 반영 버튼이 꺼진 까닭으로도 읽힌다. */}
      <div id={announcementId} className='sheetSyncNotice__live' role='status'>
        {announcement}
      </div>
      {notice && (
        // 실패 안내가 새로 생긴 것으로 읽히도록 종류가 바뀌면 새로 그린다.
        <NoticeBlock key={notice.tone} {...notice}>
          {notice.link && (
            <button
              type='button'
              className='sheetSyncNotice__link'
              aria-disabled={notice.link === 'checking'}
              onClick={linkActions[notice.link]}
            >
              {LINKS[notice.link].text}
              {LINKS[notice.link].icon}
            </button>
          )}
          {notice.canDismiss && (
            <button
              type='button'
              className='sheetSyncNotice__close'
              aria-label={SHEET_SYNC_COPY.dismissLabel}
              onClick={dismiss}
            >
              <CloseIcon aria-hidden='true' />
            </button>
          )}
        </NoticeBlock>
      )}
      {notice?.issues && <NoticeBlock tone='issues' {...notice.issues} />}
    </>
  )
}
