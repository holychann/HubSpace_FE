import ServiceAdminStatus from '../../../components/serviceAdmin/ServiceAdminStatus'
import { getPageStatusLabel } from '../utils/serviceAdminFormat'

const TONES = { ACTIVE: 'live', CLOSED: 'closed' }

// 조회 페이지의 상태. 진행 중은 초록 점, 종료는 속이 빈 고리로 보인다.
export default function PageStatus({ status }) {
  return <ServiceAdminStatus tone={TONES[status]}>{getPageStatusLabel(status)}</ServiceAdminStatus>
}
