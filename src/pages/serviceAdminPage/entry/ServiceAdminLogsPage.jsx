import { useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ServiceAdminLogTable from '../../../components/serviceAdmin/ServiceAdminLogTable'
import ServiceAdminPagination from '../../../components/serviceAdmin/ServiceAdminPagination'
import ServiceAdminTabs from '../../../components/serviceAdmin/ServiceAdminTabs'
import { fetchLogs } from '../apis/serviceAdminApi'
import { useServiceAdminResource } from '../apis/useServiceAdminResource'
import { getPageBeyondLast } from '../utils/serviceAdminFormat'
import { getPageParam, withQuery } from '../utils/serviceAdminQuery'

// '이용 정지'에는 정지 해제도 함께 보인다.
const TABS = [
  { value: '', label: '전체', countKey: 'all', emptyMessage: '작업 기록이 없어요.' },
  { value: 'CLOSE', label: '강제 종료', countKey: 'close', emptyMessage: '강제 종료 기록이 없어요.' },
  { value: 'LOCK', label: '이용 정지', countKey: 'lock', emptyMessage: '이용 정지 기록이 없어요.' },
  { value: 'WITHDRAW', label: '탈퇴 처리', countKey: 'withdraw', emptyMessage: '탈퇴 처리 기록이 없어요.' },
  { value: 'SYNC', label: '지금 동기화', countKey: 'sync', emptyMessage: '지금 동기화 기록이 없어요.' },
]

const getListPath = ({ action, page }) =>
  withQuery('/admin/logs', { action, page: page > 1 ? page : null })

// 작업 기록 (/admin/logs, Figma 817:5441). 보기만 하는 화면이다.
export default function ServiceAdminLogsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const tab = TABS.find(({ value }) => value === searchParams.get('action')) ?? TABS[0]
  const action = tab.value
  const page = getPageParam(searchParams.get('page'))

  const query = useMemo(() => ({ action, page }), [action, page])
  const { data, lastData, error, retry } = useServiceAdminResource(fetchLogs, query)

  const lastPage = data ? getPageBeyondLast(data) : null
  useEffect(() => {
    if (lastPage !== null) navigate(getListPath({ action, page: lastPage }), { replace: true })
  }, [lastPage, action, navigate])

  const loading = !error && (data === null || lastPage !== null)
  const isEmpty = !loading && data?.content.length === 0

  return (
    <>
      <div className='serviceAdmin-topbar'>
        <h1 className='serviceAdmin-topbar__title'>작업 기록</h1>
        <p className='serviceAdmin-topbar__note'>관리자가 한 작업이 자동으로 남아요</p>
      </div>

      <ServiceAdminTabs
        label='작업 종류'
        tabs={TABS.map(({ value, label, countKey }) => ({ value, label, count: lastData?.counts[countKey] }))}
        value={action}
        onChange={(next) => navigate(getListPath({ action: next, page: 1 }))}
      />

      {error && (
        <div className='serviceAdmin-message' role='alert'>
          <p>{error.message}</p>
          <button type='button' className='serviceAdmin-button' onClick={retry}>
            다시 시도
          </button>
        </div>
      )}
      {isEmpty && (
        <div className='serviceAdmin-message' role='status'>
          <p>{tab.emptyMessage}</p>
        </div>
      )}
      {!error && !isEmpty && <ServiceAdminLogTable logs={loading ? null : data.content} />}
      {loading && (
        <span className='serviceAdmin-visuallyHidden' role='status'>
          작업 기록을 불러오는 중입니다
        </span>
      )}
      {!loading && !error && !isEmpty && (
        <ServiceAdminPagination
          data={data}
          unit='건'
          onChange={(next) => navigate(getListPath({ action, page: next }))}
        />
      )}
    </>
  )
}
