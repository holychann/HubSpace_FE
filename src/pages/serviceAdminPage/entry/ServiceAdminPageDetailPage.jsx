import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import ServiceAdminLogTable from '../../../components/serviceAdmin/ServiceAdminLogTable'
import Skeleton from '../../../components/skeleton/Skeleton'
import { fetchPage } from '../apis/serviceAdminApi'
import { useServiceAdminResource } from '../apis/useServiceAdminResource'
import { CopyButton, InfoRow } from '../component/DetailInfo'
import PageCloseModal from '../component/PageCloseModal'
import PageStatus from '../component/PageStatus'
import PageSyncButton from '../component/PageSyncButton'
import SyncIssueBanner from '../component/SyncIssueBanner'
import { usePageSync } from '../component/usePageSync'
import { getPageKpis } from '../utils/pageKpi'
import {
  formatDate,
  formatDateTime,
  formatNextPolling,
  getEndDate,
  getMemberName,
  getPageTypeLabel,
  hasSyncIssue,
} from '../utils/serviceAdminFormat'
import { isIdParam } from '../utils/serviceAdminQuery'
import '../../../components/serviceAdmin/ServiceAdminDetail.css'
import './ServiceAdminPageDetailPage.css'

const END_DATE_LABELS = { ACTIVE: '자동 종료 예정', DELETED: '삭제일' }

const getSearchPath = ({ id }) => `/search?eventId=${id}`

function PageKpis({ page }) {
  return (
    <dl className='pageDetail-kpis'>
      {getPageKpis(page).map(({ label, value, unit }) => (
        <div key={label} className='pageDetail-kpi'>
          <dt>{label}</dt>
          <dd>
            {value}
            {unit && <span className='pageDetail-kpi__unit'> {unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function PageInfo({ page }) {
  const { origin, host } = window.location
  const searchPath = getSearchPath(page)

  return (
    <dl className='serviceAdminDetail-info'>
      <InfoRow label='만든 회원'>
        <Link to={`/admin/members/${page.owner.id}`} className='pageDetail-owner'>
          {getMemberName(page.owner)}
          <ServiceAdminIcon name='chevron-right' size={14} />
        </Link>
      </InfoRow>
      <InfoRow label='형식'>{getPageTypeLabel(page.type)}</InfoRow>
      <InfoRow label='만든 날'>{formatDate(page.createdAt)}</InfoRow>
      {/* 진행 중에 삭제하면 서버가 종료 시각을 삭제 시각과 같게 채운다. 먼저 종료한 페이지에서만 종료일을 따로 보인다. */}
      {page.status === 'DELETED' && page.closedAt && page.closedAt !== page.deletedAt && (
        <InfoRow label='종료일'>{formatDate(page.closedAt)}</InfoRow>
      )}
      <InfoRow label={END_DATE_LABELS[page.status] ?? '종료일'}>{getEndDate(page)}</InfoRow>
      {page.type === 'FORM' && page.sync && (
        <>
          <InfoRow label='마지막 동기화'>
            {page.sync.lastPollingAt ? formatDateTime(page.sync.lastPollingAt) : '기록 없음'}
          </InfoRow>
          {page.status === 'ACTIVE' && (
            <InfoRow label='다음 자동 시도'>{formatNextPolling(page.sync.nextPollingAt) ?? '-'}</InfoRow>
          )}
        </>
      )}
      <InfoRow label='조회에 사용할 정보'>
        {page.searchColumns?.length > 0 ? page.searchColumns.join(', ') : '-'}
      </InfoRow>
      <InfoRow label='페이지 ID'>
        {page.id}
        <CopyButton text={page.id} label='페이지 ID 복사' name='페이지 ID를' />
      </InfoRow>
      <InfoRow label='조회 링크'>
        <span className='serviceAdmin-ellipsis'>
          {host}
          {searchPath}
        </span>
        <CopyButton text={`${origin}${searchPath}`} label='조회 링크 복사' name='조회 링크를' />
      </InfoRow>
    </dl>
  )
}

function PageDetailSkeleton() {
  return (
    <div className='serviceAdminDetail-body' role='status'>
      <span className='serviceAdmin-visuallyHidden'>조회 페이지 정보를 불러오는 중입니다</span>
      <div className='serviceAdminDetail-heading'>
        <Skeleton width={56} height={18} />
        <Skeleton width={220} height={28} />
        <div className='pageDetail-kpis'>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className='pageDetail-kpi'>
              <Skeleton width={48} height={18} />
              <Skeleton width={72} height={28} />
            </div>
          ))}
        </div>
      </div>
      <div className='serviceAdminDetail-info'>
        {Array.from({ length: 7 }, (_, index) => (
          <div key={index} className='serviceAdminDetail-info__row'>
            <Skeleton width='70%' height={14} />
          </div>
        ))}
      </div>
      <div className='serviceAdminDetail-sections'>
        <Skeleton width={72} height={18} />
        <Skeleton height={88} />
      </div>
    </div>
  )
}

// syncProps 는 안내 안의 지금 동기화 버튼이 쓴다.
function PageDetail({ page, titleRef, syncProps }) {
  return (
    <div className='serviceAdminDetail-body'>
      <div className='serviceAdminDetail-heading'>
        <PageStatus status={page.status} syncIssue={page.syncIssue} />
        <h1 ref={titleRef} className='serviceAdminDetail-title' tabIndex={-1}>
          {page.title}
        </h1>
        {hasSyncIssue(page) && <SyncIssueBanner page={page} {...syncProps} />}
        <PageKpis page={page} />
      </div>

      <PageInfo page={page} />

      <div className='serviceAdminDetail-sections'>
        <section className='serviceAdminDetail-section'>
          <h2 className='serviceAdminDetail-section__title'>작업 기록</h2>
          {page.logs.length > 0 ? (
            <ServiceAdminLogTable logs={page.logs} showTarget={false} />
          ) : (
            <p className='serviceAdminDetail-section__note'>이 페이지에 한 작업이 없어요.</p>
          )}
        </section>
      </div>
    </div>
  )
}

// 조회 페이지 상세 (/admin/pages/:id, Figma 817:4945, 모바일 819:5665)
export default function ServiceAdminPageDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // 목록에서 들어왔으면 보던 탭·검색어·페이지로 돌아간다.
  const listPath = `/admin/pages${location.state?.listSearch ?? ''}`

  const isValidId = isIdParam(id)
  const { data: page, error, isRefreshing, refresh, retry } = useServiceAdminResource(
    fetchPage,
    isValidId ? id : null,
  )
  const [isCloseOpen, setIsCloseOpen] = useState(false)

  const isNotFound = !isValidId || error?.code === 'EVENT-404'
  const isActive = page?.status === 'ACTIVE'
  const isIssue = page ? hasSyncIssue(page) : false

  // 종료되면 '강제 종료' 버튼이 사라지고, 동기화 이상이 생기거나 풀리면 '지금 동기화' 버튼이 안내와 조치 자리를 오간다.
  // 누른 버튼에 있던 포커스가 갈 곳을 잃으므로 제목으로 옮긴다. 상태와 안내가 제목에 붙어 있어 바뀐 결과가 함께 보인다.
  // 포커스에 딸린 스크롤은 브라우저마다 멈추는 자리가 달라, 막아 두고 직접 스크롤한다(여백은 CSS 의 scroll-margin-top).
  const titleRef = useRef(null)
  const prevRef = useRef({ isActive, isIssue })
  useEffect(() => {
    const prev = prevRef.current
    prevRef.current = { isActive, isIssue }
    const isMoved = prev.isActive && (!isActive || prev.isIssue !== isIssue)
    if (isMoved && titleRef.current && document.activeElement === document.body) {
      titleRef.current.focus({ preventScroll: true })
      titleRef.current.scrollIntoView({ block: 'nearest' })
    }
  }, [isActive, isIssue])

  // 조치가 끝난 뒤에 할 일. 없어진 페이지의 주소가 뒤로 가기에 남지 않게 바꿔 쓴다.
  const finish = useCallback(
    (next) => {
      if (next === 'list') navigate(listPath, { replace: true })
      else refresh()
    },
    [navigate, listPath, refresh],
  )

  // 목록에서 누르고 바로 들어왔으면 이 화면에서도 동기화 중으로 보이고, 끝나면 새로 읽는다.
  const handleSynced = useCallback((synced) => synced.id === id && finish(synced.next), [id, finish])
  const { syncingIds, sync } = usePageSync(handleSynced)
  const isSyncing = syncingIds.includes(id)
  const syncProps = { isSyncing, isBlocked: isRefreshing, onSync: () => sync(id) }

  // 동기화하는 동안과 조치 뒤 상세를 새로 읽는 동안은 이전 상태의 조치를 다시 열 수 없게 한다.
  const isCloseBlocked = isSyncing || isRefreshing
  const handleOpen = () => {
    if (!isCloseBlocked) setIsCloseOpen(true)
  }

  const handleFinish = (next) => {
    setIsCloseOpen(false)
    finish(next)
  }

  return (
    <div className='serviceAdminDetail pageDetail'>
      <div className='serviceAdmin-topbar'>
        <Link to={listPath} className='serviceAdminDetail-back'>
          <ServiceAdminIcon name='chevron-left' />
          조회 페이지
        </Link>
      </div>

      {/* 삭제된 페이지는 조회 링크도 열리지 않아 할 수 있는 조치가 없다. 빈 채로 두면 모바일 화면 아래에 빈 띠가 남는다. */}
      {page && page.status !== 'DELETED' && (
        <div className='serviceAdminDetail-actions'>
          <a
            href={`${window.location.origin}${getSearchPath(page)}`}
            target='_blank'
            rel='noopener noreferrer'
            className='serviceAdmin-button'
          >
            조회 페이지 열기
          </a>
          {/* 동기화 이상이면 이 버튼은 안내 안에 있다. */}
          {isActive && page.type === 'FORM' && !isIssue && <PageSyncButton {...syncProps} />}
          {/* 새로 읽는 동안 disabled 를 쓰면 모달이 돌려준 포커스가 사라지므로 aria-disabled 로 막는다. */}
          {isActive && (
            <button
              type='button'
              className='serviceAdmin-button serviceAdmin-button--danger'
              aria-disabled={isCloseBlocked}
              onClick={handleOpen}
            >
              강제 종료
            </button>
          )}
        </div>
      )}

      {isNotFound ? (
        <div className='serviceAdmin-message serviceAdminDetail-message' role='alert'>
          <p>조회 페이지를 찾을 수 없어요. 삭제됐거나 주소가 잘못됐을 수 있어요.</p>
          <Link to={listPath} className='serviceAdmin-button'>
            조회 페이지 목록으로
          </Link>
        </div>
      ) : error ? (
        <div className='serviceAdmin-message serviceAdminDetail-message' role='alert'>
          <p>{error.message}</p>
          <button type='button' className='serviceAdmin-button' onClick={retry}>
            다시 시도
          </button>
        </div>
      ) : page ? (
        <PageDetail page={page} titleRef={titleRef} syncProps={syncProps} />
      ) : (
        <PageDetailSkeleton />
      )}

      {page && isCloseOpen && (
        <PageCloseModal page={page} onClose={() => setIsCloseOpen(false)} onFinish={handleFinish} />
      )}
    </div>
  )
}
