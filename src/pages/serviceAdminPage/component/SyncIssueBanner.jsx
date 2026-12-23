import { useId } from 'react'
import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import { formatNextPolling, formatSyncTime } from '../utils/serviceAdminFormat'
import { getSyncErrorBanner } from '../utils/syncError'
import { copyText } from './copyText'
import PageSyncButton from './PageSyncButton'
import './SyncIssueBanner.css'

// 조회 페이지 상세에서 응답을 못 가져오는 이유와 할 일을 알린다 (Figma 817:4945, 다크 819:6037, 모바일 819:5665).
// 모바일에서는 시안대로 아이콘과 덧붙이는 글을 뺀다. 다음 자동 시도는 아래 정보 줄에도 있다.
export default function SyncIssueBanner({ page, isSyncing, isBlocked, onSync }) {
  const titleId = useId()
  const { title, hint, more } = getSyncErrorBanner(page.sync?.errorCode)
  const nextPolling = formatNextPolling(page.sync?.nextPollingAt)
  const { email } = page.owner

  return (
    <section className='syncIssue' aria-labelledby={titleId}>
      <span className='syncIssue-icon'>
        <ServiceAdminIcon name='alert-triangle' />
      </span>
      <div className='syncIssue-body'>
        <h2 id={titleId} className='syncIssue-title'>
          {title}
        </h2>
        <p className='syncIssue-hint'>
          {hint}
          {more && <span className='syncIssue-more'> {more}</span>}
        </p>
        <p className='syncIssue-time'>
          마지막 동기화 {formatSyncTime(page.sync?.lastPollingAt)}
          {nextPolling && <span className='syncIssue-more'> · 다음 자동 시도 {nextPolling}</span>}
        </p>
        <div className='syncIssue-actions'>
          {email && (
            <button
              type='button'
              className='serviceAdmin-button'
              onClick={() => copyText(email, '회원 이메일을')}
            >
              회원 이메일 복사
            </button>
          )}
          <PageSyncButton isSyncing={isSyncing} isBlocked={isBlocked} onSync={onSync} />
        </div>
      </div>
    </section>
  )
}
