import { useEffect, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { toast } from 'sonner'
import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import Skeleton from '../../../components/skeleton/Skeleton'
import { fetchStats } from '../apis/serviceAdminApi'
import { useServiceAdminResource } from '../apis/useServiceAdminResource'
import MonthlyBars from '../component/MonthlyBars'
import OverviewSection from '../component/OverviewSection'
import RowBars from '../component/RowBars'
import { FAILURE_TOAST_DURATION_MS } from '../component/useMemberAction'
import ViewTrend from '../component/ViewTrend'
import {
  getCompositionBars,
  getLongestValue,
  getMonthlyBars,
  getMonthlyNote,
  getOverviewKpis,
  getTopPageBars,
} from '../utils/overviewStats'
import { formatAsOf, formatCount } from '../utils/serviceAdminFormat'
import './ServiceAdminOverviewPage.css'

// 조회할 것이 하나뿐이라 늘 같은 값이다.
const STATS_QUERY = 'stats'

function OverviewKpis({ stats }) {
  const kpis = getOverviewKpis(stats)

  return (
    <dl className='overview-kpis' style={{ '--value-length': getLongestValue(kpis) }}>
      {kpis.map(({ label, value, unit, note }) => (
        <div key={label} className='overview-kpi'>
          <dt>{label}</dt>
          <dd className='overview-kpi__value'>
            {value}
            <span className='overview-kpi__unit'>{unit}</span>
          </dd>
          <dd className='overview-kpi__note'>{note}</dd>
        </div>
      ))}
    </dl>
  )
}

function OverviewContent({ stats }) {
  const { today, viewTrend, monthly, topPages, pageComposition } = stats
  const { joinedMembers, createdPages } = useMemo(() => getMonthlyBars(monthly), [monthly])
  const monthlyNote = getMonthlyNote(today)

  return (
    <div className='overview'>
      <OverviewKpis stats={stats} />
      <ViewTrend viewTrend={viewTrend} />
      <div className='overview-columns'>
        <MonthlyBars title='월별 가입' note={monthlyNote} unit='명' bars={joinedMembers} />
        <MonthlyBars title='월별 조회 페이지 생성' note={monthlyNote} unit='개' bars={createdPages} />
      </div>
      <div className='overview-columns'>
        <OverviewSection title='조회가 많은 페이지' note='누적 조회 수'>
          {topPages.length > 0 ? (
            <RowBars bars={getTopPageBars(topPages)} unit='회' className='overview-rows--topPages' />
          ) : (
            <p className='overview-empty'>아직 조회 기록이 있는 페이지가 없어요.</p>
          )}
        </OverviewSection>
        <OverviewSection title='조회 페이지 구성' note={`전체 ${formatCount(pageComposition.total)}개`}>
          <RowBars bars={getCompositionBars(pageComposition)} unit='개' className='overview-rows--composition' />
        </OverviewSection>
      </div>
    </div>
  )
}

// 불러온 뒤에 자리가 밀리지 않게 구역마다 같은 높이를 잡아 둔다.
function OverviewSkeleton() {
  return (
    <div className='overview' role='status'>
      <span className='serviceAdmin-visuallyHidden'>현황을 불러오는 중입니다</span>
      <div className='overview-kpis'>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className='overview-kpi'>
            <Skeleton width={72} height={18} />
            <Skeleton width={96} height={null} className='overview-skeleton__value' />
            <Skeleton width={112} height={18} />
          </div>
        ))}
      </div>
      <div className='overview-section'>
        <Skeleton width={72} height={22} />
        <Skeleton height={null} className='overview-skeleton__trend' />
      </div>
      {['months', 'rows'].map((name) => (
        <div key={name} className='overview-columns'>
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className='overview-section'>
              <Skeleton width={120} height={22} />
              <Skeleton height={null} className={`overview-skeleton__${name}`} />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

// 현황 (/admin, Figma 817:4537, 모바일 819:5459). 보기만 하는 화면이다.
export default function ServiceAdminOverviewPage() {
  const { refreshIssueCount } = useOutletContext()
  const {
    data: stats,
    error,
    refreshError,
    isRefreshing,
    refresh,
    retry,
  } = useServiceAdminResource(fetchStats, STATS_QUERY)
  const isLoading = !stats && !error
  const isBusy = isLoading || isRefreshing
  const asOf = formatAsOf(stats?.asOf)

  // 새로고침에 실패하면 보던 숫자를 그대로 두고 토스트로만 알린다. 기준 시각도 이전 그대로라 언제의 숫자인지 알 수 있다.
  useEffect(() => {
    if (refreshError) toast.error(refreshError.message, { duration: FAILURE_TOAST_DURATION_MS })
  }, [refreshError])

  // 메뉴의 동기화 이상 개수도 같은 때의 것으로 맞춘다.
  const handleRefresh = () => {
    if (isBusy) return
    if (stats) refresh({ keepsDataOnError: true })
    else retry()
    refreshIssueCount()
  }

  return (
    <>
      <div className='serviceAdmin-topbar overview-topbar'>
        <h1 className='serviceAdmin-topbar__title'>현황</h1>
        <div className='overview-topbar__side'>
          {asOf && <p className='serviceAdmin-topbar__note overview-topbar__asOf'>{asOf}</p>}
          {/* 부르는 동안 disabled 를 쓰면 누른 포커스가 사라지므로 aria-disabled 로 막는다. */}
          <button
            type='button'
            className='overview-refresh'
            aria-label='새로고침'
            aria-disabled={isBusy}
            onClick={handleRefresh}
          >
            <ServiceAdminIcon name='refresh-cw' />
          </button>
          <span className='serviceAdmin-visuallyHidden' role='status'>
            {isRefreshing && '현황을 새로 불러오는 중입니다'}
          </span>
        </div>
      </div>

      {error ? (
        <div className='serviceAdmin-message' role='alert'>
          <p>{error.message}</p>
          <button type='button' className='serviceAdmin-button' onClick={handleRefresh}>
            다시 시도
          </button>
        </div>
      ) : stats ? (
        <OverviewContent stats={stats} />
      ) : (
        <OverviewSkeleton />
      )}
    </>
  )
}
