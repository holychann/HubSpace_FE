import ServiceAdminStatus from '../../../components/serviceAdmin/ServiceAdminStatus'
import { getMemberStatusLabel } from '../utils/serviceAdminFormat'

// 정상은 글자만, 이용 정지만 빨간 점과 굵은 글자로 보인다.
export default function MemberStatus({ status }) {
  return (
    <ServiceAdminStatus tone={status === 'LOCKED' ? 'danger' : undefined}>
      {getMemberStatusLabel(status)}
    </ServiceAdminStatus>
  )
}
