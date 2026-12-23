import { Link } from 'react-router-dom'
import ServiceAdminLinkRow from '../../../components/serviceAdmin/ServiceAdminLinkRow'
import { formatCount, getEndDate, getPageTypeLabel } from '../utils/serviceAdminFormat'
import CountCell from './CountCell'
import PageStatus from './PageStatus'
import './MemberPageTable.css'

// 회원이 만든 조회 페이지. 행을 누르면 조회 페이지 상세로 간다.
export default function MemberPageTable({ pages }) {
  return (
    <table className='serviceAdmin-table memberPages'>
      <thead>
        <tr>
          <th scope='col'>페이지</th>
          <th scope='col' className='memberPages-type'>형식</th>
          <th scope='col' className='memberPages-status'>상태</th>
          <th scope='col' className='memberPages-count serviceAdmin-table__number'>인원</th>
          <th scope='col' className='memberPages-views serviceAdmin-table__number'>조회 수</th>
          <th scope='col' className='memberPages-end serviceAdmin-table__number'>종료일</th>
        </tr>
      </thead>
      <tbody>
        {pages.map((page) => {
          const type = getPageTypeLabel(page.type)
          const endDate = getEndDate(page)
          const path = `/admin/pages/${page.id}`
          return (
            <ServiceAdminLinkRow
              key={page.id}
              to={path}
              className={page.status === 'ACTIVE' ? '' : 'serviceAdmin-table__row--closed'}
            >
              <td className='serviceAdmin-table__main'>
                <Link to={path} className='serviceAdmin-ellipsis serviceAdmin-table__link' title={page.title}>
                  {page.title}
                </Link>
                <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>
                  {type} · {formatCount(page.count)}명 · 조회 {formatCount(page.viewCount)}회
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
                {endDate}
              </td>
            </ServiceAdminLinkRow>
          )
        })}
      </tbody>
    </table>
  )
}
