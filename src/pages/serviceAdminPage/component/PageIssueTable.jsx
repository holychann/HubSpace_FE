import { Link } from 'react-router-dom'
import ServiceAdminLinkRow from '../../../components/serviceAdmin/ServiceAdminLinkRow'
import Skeleton from '../../../components/skeleton/Skeleton'
import { formatElapsed, formatSyncTime, getMemberName } from '../utils/serviceAdminFormat'
import { getSyncErrorReason } from '../utils/syncError'
import PageSyncButton from './PageSyncButton'
import './PageIssueTable.css'

const SKELETON_COUNT = 4

function IssueRow({ page, listSearch, isSyncing, isBlocked, onSync }) {
  const path = `/admin/pages/${page.id}`
  // 상세에서 뒤로 링크를 눌러도 보던 탭·검색어·페이지로 돌아온다.
  const state = { listSearch }
  const titleId = `page-issue-${page.id}`
  const ownerName = getMemberName(page.owner)
  const owner = page.owner.email ? `${ownerName} · ${page.owner.email}` : ownerName
  const { reason, hint } = getSyncErrorReason(page.sync?.errorCode)
  const lastPollingAt = page.sync?.lastPollingAt

  return (
    <ServiceAdminLinkRow to={path} state={state}>
      <td className='serviceAdmin-table__main'>
        <Link
          id={titleId}
          to={path}
          state={state}
          className='serviceAdmin-ellipsis serviceAdmin-table__link'
          title={page.title}
        >
          {page.title}
        </Link>
        <span className='serviceAdmin-ellipsis pageIssues-sub' title={owner}>
          {owner}
        </span>
      </td>
      <td className='pageIssues-lead'>
        {reason}
        <span className='pageIssues-sub'>{hint}</span>
      </td>
      <td className='pageIssues-lead pageIssues-time'>
        <span className='serviceAdmin-compactOnly'>마지막 동기화 </span>
        {formatElapsed(lastPollingAt)}
        {lastPollingAt && <span className='pageIssues-sub'>{formatSyncTime(lastPollingAt)}</span>}
      </td>
      <td className='pageIssues-action'>
        <PageSyncButton
          isSyncing={isSyncing}
          isBlocked={isBlocked}
          onSync={() => onSync(page.id)}
          describedBy={titleId}
        />
      </td>
    </ServiceAdminLinkRow>
  )
}

function SkeletonRow() {
  return (
    <tr aria-hidden='true'>
      <td className='serviceAdmin-table__main'>
        <Skeleton width='40%' height={16} />
        <span className='pageIssues-sub'>
          <Skeleton width='60%' height={14} />
        </span>
      </td>
      <td className='pageIssues-lead'>
        <Skeleton width={140} height={16} />
        <span className='pageIssues-sub'>
          <Skeleton width={172} height={14} />
        </span>
      </td>
      <td className='pageIssues-lead pageIssues-time'>
        <Skeleton width={60} height={16} />
        <span className='pageIssues-sub'>
          <Skeleton width={72} height={14} />
        </span>
      </td>
      <td className='pageIssues-action'>
        <Skeleton width={90} height={32} />
      </td>
    </tr>
  )
}

/**
 * 조회 페이지 목록의 '동기화 이상' 탭 (Figma 824:6602, 다크 824:7415). 멈춘 이유를 보며 바로 다시 동기화한다.
 * @param pages      null 이면 불러오는 중이다
 * @param syncingIds 지금 동기화하는 페이지들. 여러 행을 함께 동기화할 수 있다
 * @param isBlocked  목록을 새로 읽는 동안이라 모든 버튼을 막을지
 */
export default function PageIssueTable({ pages, listSearch, syncingIds, isBlocked, onSync }) {
  return (
    <table className='serviceAdmin-table pageIssues'>
      <thead>
        <tr>
          <th scope='col'>페이지</th>
          <th scope='col' className='pageIssues-col--reason'>멈춘 이유</th>
          <th scope='col' className='pageIssues-col--time'>마지막 동기화</th>
          <th scope='col' className='pageIssues-col--action'>
            <span className='serviceAdmin-visuallyHidden'>조치</span>
          </th>
        </tr>
      </thead>
      <tbody aria-busy={pages === null}>
        {pages === null
          ? Array.from({ length: SKELETON_COUNT }, (_, index) => <SkeletonRow key={index} />)
          : pages.map((page) => (
              <IssueRow
                key={page.id}
                page={page}
                listSearch={listSearch}
                isSyncing={syncingIds.includes(page.id)}
                isBlocked={isBlocked}
                onSync={onSync}
              />
            ))}
      </tbody>
    </table>
  )
}
