// FORM 생성 화면의 미저장 이탈 판단. 브라우저 전역에 기대지 않아 node --test 로 검증한다.
import { shouldBlockNavigation } from '../../../utils/leaveGuard.js'

const CONSENT_PARAM = 'googleConsent'

// Google 권한 화면에서 돌아오면 /newform?googleConsent=success|denied 로 들어와 입력값을 되살린 뒤 쿼리만 지운다.
export const isConsentQueryCleanup = ({ currentLocation, nextLocation }) =>
  currentLocation.pathname === nextLocation.pathname &&
  new URLSearchParams(currentLocation.search).has(CONSENT_PARAM) &&
  !new URLSearchParams(nextLocation.search).has(CONSENT_PARAM)

// 쿼리만 지우는 이동은 화면을 떠나는 것이 아니므로, 되살린 입력값이 있어도 막지 않는다.
export const shouldBlockFormCreateLeave = (navigation) =>
  !isConsentQueryCleanup(navigation) && shouldBlockNavigation(navigation)
