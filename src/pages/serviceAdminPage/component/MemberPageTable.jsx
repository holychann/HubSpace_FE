import ServiceAdminStatus from '../../../components/serviceAdmin/ServiceAdminStatus'
import { formatCount, getEndDate, getPageStatusLabel, getPageTypeLabel } from '../utils/serviceAdminFormat'
import CountCell from './CountCell'
import './MemberPageTable.css'

const STATUS_TONES = { ACTIVE: 'live', CLOSED: 'closed' }

// 회원이 만든 조회 페이지. 조회 페이지 상세 화면이 아직 없어 링크하지 않는다.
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
          return (
            <tr key={page.id} className={page.status === 'ACTIVE' ? undefined : 'memberPages-row--closed'}>
              <td className='serviceAdmin-table__main'>
                <span className='serviceAdmin-ellipsis' title={page.title}>
                  {page.title}
                </span>
                <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>
                  {type} · {formatCount(page.count)}명 · 조회 {formatCount(page.viewCount)}회
                </span>
              </td>
              <td className='serviceAdmin-table__muted serviceAdmin-table__wideOnly'>{type}</td>
              <td className='serviceAdmin-table__side'>
                <ServiceAdminStatus tone={STATUS_TONES[page.status]}>
                  {getPageStatusLabel(page.status)}
                </ServiceAdminStatus>
                <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>{endDate}</span>
              </td>
              <CountCell value={page.count} />
              <CountCell value={page.viewCount} />
              <td className='serviceAdmin-table__number serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
                {endDate}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
