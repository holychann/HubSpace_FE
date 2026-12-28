import './sheetSync.css'
import { useLayoutEffect, useRef } from 'react'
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

// 안내 하나. 상세정보의 다시 고르기도 같은 모양으로 쓴다. children 은 오른쪽(모바일은 아래)에 두는 링크와 닫기다.
export function NoticeBlock({ tone, title, lines, children }) {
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

// 안내의 버튼. 누르고 나면 안내와 함께 사라지는 것이 많다. 포커스가 있던 채로 사라지면 '시트 내용 반영' 버튼으로 옮긴다.
function NoticeButton({ syncButtonId, ...props }) {
  const buttonRef = useRef(null)

  // 정리는 버튼이 화면에서 빠지기 직전에 하므로 아직 포커스가 남아 있다.
  useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (document.activeElement === button) document.getElementById(syncButtonId)?.focus()
    }
  }, [syncButtonId])

  return <button type='button' ref={buttonRef} {...props} />
}

/**
 * 시트 내용 반영의 결과와 이어 할 일. 카드 안에서 SheetSyncRow 바로 아래에 둔다.
 * 아래 셋은 상세정보처럼 목록이 아닌 것을 보여 주는 화면만 넘긴다.
 * @param {boolean} isRelinking 다시 고르는 중인지. '시트 내용 반영' 버튼이 없어 '저장'을 가리키는 문구로 바꾼다
 * @param {() => Promise<boolean>} onRefresh '최신 정보 불러오기'가 부를 함수. 새 값이 화면에 보이면 true 를 돌려준다
 * @param {() => void} onGrantPermission 'Google 권한 허용하기'를 눌렀을 때. 입력값을 두고 구글로 가는 일까지 한다
 */
export default function SheetSyncNotice({
  event,
  isRelinking = false,
  onRefresh,
  onGrantPermission,
}) {
  const { notice, announcement, announcementId, buttonId, check, dismiss, refresh } = useSheetSync(
    event,
    { isRelinking },
  )
  const { pathname } = useLocation()

  // 허용하고 돌아오면 이 화면에 다시 온다. 반영은 저절로 다시 하지 않는다.
  const grantPermission = onGrantPermission ?? (() => requestGoogleConsent({}, pathname))
  const linkActions = {
    googlePermission: grantPermission,
    refresh: () => refresh(onRefresh),
    check,
  }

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
            <NoticeButton
              syncButtonId={buttonId}
              className='sheetSyncNotice__link'
              aria-disabled={notice.link === 'checking'}
              onClick={linkActions[notice.link]}
            >
              {LINKS[notice.link].text}
              {LINKS[notice.link].icon}
            </NoticeButton>
          )}
          {notice.canDismiss && (
            <NoticeButton
              syncButtonId={buttonId}
              className='sheetSyncNotice__close'
              aria-label={SHEET_SYNC_COPY.dismissLabel}
              onClick={dismiss}
            >
              <CloseIcon aria-hidden='true' />
            </NoticeButton>
          )}
        </NoticeBlock>
      )}
      {notice?.issues && <NoticeBlock tone='issues' {...notice.issues} />}
    </>
  )
}
