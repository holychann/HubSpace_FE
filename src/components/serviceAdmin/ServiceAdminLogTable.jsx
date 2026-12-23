import { Link } from 'react-router-dom'
import {
  formatDateTime,
  getActionLabel,
  getLogAdminName,
  getLogTarget,
} from '../../pages/serviceAdminPage/utils/serviceAdminFormat'
import Skeleton from '../skeleton/Skeleton'
import './ServiceAdminLogTable.css'

const SKELETON_COUNT = 8

function LogTarget({ target }) {
  const { text, memberId, isGone } = getLogTarget(target)
  if (memberId === null) {
    return <span className={isGone ? 'serviceAdminLogs-target--gone' : undefined}>{text}</span>
  }
  return (
    <Link to={`/admin/members/${memberId}`} className='serviceAdminLogs-target__link'>
      {text}
    </Link>
  )
}

// 관리자의 작업 기록 표. 작업 기록 화면과 회원 상세가 함께 쓴다.
// 회원 상세에서는 대상이 늘 그 회원이라 showTarget 을 끈다. logs 가 null 이면 불러오는 중이다.
export default function ServiceAdminLogTable({ logs, showTarget = true }) {
  return (
    <table
      className={`serviceAdmin-table serviceAdminLogs${showTarget ? '' : ' serviceAdminLogs--noTarget'}`}
    >
      <thead>
        <tr>
          <th scope='col' className='serviceAdminLogs-time'>시각</th>
          <th scope='col' className='serviceAdminLogs-action'>작업</th>
          {showTarget && <th scope='col'>대상</th>}
          <th scope='col'>사유</th>
          <th scope='col' className='serviceAdminLogs-admin serviceAdmin-table__number'>관리자</th>
        </tr>
      </thead>
      <tbody aria-busy={logs === null}>
        {logs === null &&
          Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <tr key={index} aria-hidden='true'>
              <td className='serviceAdmin-table__wideOnly'>
                <Skeleton width={110} height={14} />
              </td>
              <td className='serviceAdmin-table__main'>
                <Skeleton width={64} height={16} />
              </td>
              {showTarget && (
                <td>
                  <Skeleton width={96} height={16} />
                </td>
              )}
              <td className='serviceAdminLogs-reason'>
                <Skeleton width='50%' height={14} />
              </td>
              <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
                <Skeleton width={40} height={14} />
              </td>
            </tr>
          ))}
        {logs?.map((log) => {
          const time = formatDateTime(log.createdAt)
          const adminName = getLogAdminName(log.admin)
          return (
            <tr key={log.id}>
              <td className='serviceAdminLogs-timeCell serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
                {time}
              </td>
              <td className='serviceAdmin-table__main'>{getActionLabel(log.action)}</td>
              {showTarget && (
                <td className='serviceAdminLogs-target'>
                  <LogTarget target={log.target} />
                </td>
              )}
              <td className='serviceAdminLogs-reason'>
                <span className='serviceAdmin-compactOnly'>{time} · </span>
                {log.reason || '-'}
                {log.action === 'MEMBER_WITHDRAW' && log.result === 'IN_PROGRESS' && (
                  <span className='serviceAdminLogs-progress'>진행 중</span>
                )}
                <span className='serviceAdmin-compactOnly'> · {adminName}</span>
              </td>
              <td className='serviceAdmin-table__number serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
                {adminName}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
