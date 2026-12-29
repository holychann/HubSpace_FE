import ServiceAdminStatus from '../../../components/serviceAdmin/ServiceAdminStatus'
import { getPageStatusLabel, hasSyncIssue } from '../utils/serviceAdminFormat'

const TONES = { ACTIVE: 'live', CLOSED: 'closed' }

// 조회 페이지의 상태. 진행 중은 초록 점, 종료는 속이 빈 고리, 진행 중인데 응답을 못 가져오면 주황 점과 굵은 글자로 보인다.
// 삭제는 점 없이 글자만 둔다. 빨강과 주황은 이용 정지와 동기화 이상의 색이라 쓰지 않는다.
export default function PageStatus({ status, syncIssue }) {
  if (hasSyncIssue({ status, syncIssue })) return <ServiceAdminStatus tone='issue'>동기화 이상</ServiceAdminStatus>
  return <ServiceAdminStatus tone={TONES[status]}>{getPageStatusLabel(status)}</ServiceAdminStatus>
}
