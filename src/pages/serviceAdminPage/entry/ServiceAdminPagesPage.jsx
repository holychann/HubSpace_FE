import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import ServiceAdminLinkRow from '../../../components/serviceAdmin/ServiceAdminLinkRow'
import ServiceAdminPagination from '../../../components/serviceAdmin/ServiceAdminPagination'
import ServiceAdminTabs from '../../../components/serviceAdmin/ServiceAdminTabs'
import Skeleton from '../../../components/skeleton/Skeleton'
import { fetchPages } from '../apis/serviceAdminApi'
import { useServiceAdminResource } from '../apis/useServiceAdminResource'
import CountCell from '../component/CountCell'
import ListTopbar from '../component/ListTopbar'
import PageIssueTable from '../component/PageIssueTable'
import PageStatus from '../component/PageStatus'
import { useListSearch } from '../component/useListSearch'
import { usePageSync } from '../component/usePageSync'
import { toSearchQuery } from '../utils/memberSearchInput'
import { getPageListPath, getPagesEmptyMessage, getPageStatusParam, PAGE_TABS } from '../utils/pageList'
import {
  formatCount,
  formatDate,
  getEndDate,
  getMemberName,
  getPageBeyondLast,
  getPageTypeLabel,
} from '../utils/serviceAdminFormat'
import { getPageParam } from '../utils/serviceAdminQuery'
import './ServiceAdminPagesPage.css'

const SKELETON_COUNT = 10

function PageRow({ page, listSearch }) {
  const path = `/admin/pages/${page.id}`
  // 상세에서 뒤로 링크를 눌러도 보던 탭·검색어·페이지로 돌아온다.
  const state = { listSearch }
  const ownerName = getMemberName(page.owner)
  const type = getPageTypeLabel(page.type)
  const endDate = getEndDate(page)

  return (
    <ServiceAdminLinkRow
      to={path}
      state={state}
      className={page.status === 'ACTIVE' ? '' : 'serviceAdmin-table__row--closed'}
    >
      <td className='serviceAdmin-table__main'>
        <Link
          to={path}
          state={state}
          className='serviceAdmin-ellipsis serviceAdmin-table__link'
          title={page.title}
        >
          {page.title}
        </Link>
        <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>
          {ownerName} · {type} · {formatCount(page.count)}명
        </span>
      </td>
      <td className='serviceAdmin-table__wideOnly'>
        <span className='serviceAdmin-ellipsis' title={ownerName}>
          {ownerName}
        </span>
      </td>
      <td className='serviceAdmin-table__muted serviceAdmin-table__wideOnly'>{type}</td>
      <td className='serviceAdmin-table__side'>
        <PageStatus status={page.status} syncIssue={page.syncIssue} />
        <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>{endDate}</span>
      </td>
      <CountCell value={page.count} />
      <CountCell value={page.viewCount} />
      <td className='serviceAdmin-table__number serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
        {formatDate(page.createdAt)}
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
        {endDate}
      </td>
    </ServiceAdminLinkRow>
  )
}

function SkeletonRow() {
  return (
    <tr aria-hidden='true'>
      <td className='serviceAdmin-table__main'>
        <Skeleton width='40%' height={16} />
        <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>
          <Skeleton width={140} height={14} />
        </span>
      </td>
      <td className='serviceAdmin-table__wideOnly'>
        <Skeleton width={48} height={14} />
      </td>
      <td className='serviceAdmin-table__wideOnly'>
        <Skeleton width={36} height={14} />
      </td>
      <td className='serviceAdmin-table__side'>
        <Skeleton width={52} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={24} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={28} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={68} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={68} height={14} />
      </td>
    </tr>
  )
}

// pages 가 null 이면 불러오는 중이다. endLabel 은 마지막 날짜 열의 이름이다.
function PageTable({ pages, endLabel, listSearch }) {
  return (
    <table className='serviceAdmin-table serviceAdminPages-table'>
      <thead>
        <tr>
          <th scope='col'>페이지</th>
          <th scope='col' className='serviceAdminPages-col--owner'>만든 회원</th>
          <th scope='col' className='serviceAdminPages-col--type'>형식</th>
          <th scope='col' className='serviceAdminPages-col--status'>상태</th>
          <th scope='col' className='serviceAdminPages-col--count serviceAdmin-table__number'>인원</th>
          <th scope='col' className='serviceAdminPages-col--views serviceAdmin-table__number'>조회 수</th>
          <th scope='col' className='serviceAdminPages-col--created serviceAdmin-table__number'>생성일</th>
          <th scope='col' className='serviceAdminPages-col--end serviceAdmin-table__number'>{endLabel}</th>
        </tr>
      </thead>
      <tbody aria-busy={pages === null}>
        {pages === null
          ? Array.from({ length: SKELETON_COUNT }, (_, index) => <SkeletonRow key={index} />)
          : pages.map((item) => <PageRow key={item.id} page={item} listSearch={listSearch} />)}
      </tbody>
    </table>
  )
}

// 조회 페이지 목록 (/admin/pages, Figma 817:4818, 모바일 819:5583). 탭·검색어·페이지는 주소에 두어 상세에서 뒤로 오면 같은 목록이 보인다.
export default function ServiceAdminPagesPage() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const [searchParams] = useSearchParams()
  const status = getPageStatusParam(searchParams.get('status'))
  const q = toSearchQuery(searchParams.get('q'))
  const page = getPageParam(searchParams.get('page'))

  const query = useMemo(() => ({ status, q, page }), [status, q, page])
  const { data, lastData, error, isRefreshing, refresh, retry } = useServiceAdminResource(fetchPages, query)
  const isIssueTab = status === 'ISSUE'

  // 첫 페이지부터 찾는다. 글자마다 뒤로 가기 기록이 쌓이지 않게 주소를 바꿔 쓴다.
  const handleSearch = useCallback(
    (next) => navigate(getPageListPath({ status, q: next, page: 1 }), { replace: true }),
    [status, navigate],
  )
  const { typedQuery, inputProps } = useListSearch(q, handleSearch)

  // 동기화에 성공한 페이지는 동기화 이상 목록에서 빠지며, 그 행의 버튼에 있던 포커스가 갈 곳을 잃는다. 고른 탭으로 옮긴다.
  const tabsRef = useRef(null)
  const holdsFocusRef = useRef(false)
  const handleSynced = useCallback(() => {
    holdsFocusRef.current = document.activeElement?.closest('.pageIssues') != null
    refresh()
  }, [refresh])
  useEffect(() => {
    if (!holdsFocusRef.current) return
    holdsFocusRef.current = false
    if (document.activeElement === document.body) {
      tabsRef.current.querySelector("[aria-pressed='true']").focus()
    }
  }, [data, error])
  const { syncingIds, sync } = usePageSync(handleSynced)

  // 강제 종료나 동기화 뒤 목록이 줄어 지금 페이지가 비었으면 마지막 페이지를 보여 준다.
  const lastPage = data ? getPageBeyondLast(data) : null
  useEffect(() => {
    if (lastPage !== null) navigate(getPageListPath({ status, q, page: lastPage }), { replace: true })
  }, [lastPage, status, q, navigate])

  const loading = !error && (data === null || lastPage !== null)
  const isEmpty = !loading && data?.content.length === 0
  const counts = lastData?.counts

  return (
    <>
      <ListTopbar
        title='조회 페이지'
        total={counts?.all}
        unit='개'
        searchLabel='제목, 링크, 만든 회원으로 찾기'
        inputProps={inputProps}
      />

      <div ref={tabsRef} className='serviceAdminPages-tabRow'>
        <ServiceAdminTabs
          label='조회 페이지 상태'
          tabs={PAGE_TABS.map(({ value, label, countKey }) => ({ value, label, count: counts?.[countKey] }))}
          value={status}
          onChange={(next) => navigate(getPageListPath({ status: next, q: typedQuery, page: 1 }))}
        />
        {isIssueTab && <p className='serviceAdminPages-note'>5~10분마다 자동으로 다시 시도해요</p>}
      </div>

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
          <p>{getPagesEmptyMessage(query)}</p>
        </div>
      )}
      {!error && !isEmpty && !isIssueTab && (
        <PageTable
          pages={loading ? null : data.content}
          endLabel={status === 'DELETED' ? '삭제일' : '종료일'}
          listSearch={search}
        />
      )}
      {!error && !isEmpty && isIssueTab && (
        <PageIssueTable
          pages={loading ? null : data.content}
          listSearch={search}
          syncingIds={syncingIds}
          isBlocked={isRefreshing}
          onSync={sync}
        />
      )}
      {loading && (
        <span className='serviceAdmin-visuallyHidden' role='status'>
          조회 페이지 목록을 불러오는 중입니다
        </span>
      )}
      {!loading && !error && !isEmpty && (
        <ServiceAdminPagination
          data={data}
          unit='개'
          onChange={(next) => navigate(getPageListPath({ status, q, page: next }))}
        />
      )}
    </>
  )
}
