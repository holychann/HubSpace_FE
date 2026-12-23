// 지금 동기화의 결과마다 화면이 할 일을 정한다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// succeeded 토스트를 성공 모양으로 띄울지
// toast     토스트로 보일 문구. null 이면 띄우지 않는다
// next      'reload'(지금 화면을 다시 부름) | 'list'(없어진 페이지라 목록으로) | 'stay'(그대로 둠)
import { ADMIN_SYNC_UNKNOWN_MESSAGE } from '../../../apis/requestTimeout.js'
import { formatCount } from './serviceAdminFormat.js'
import { getSyncErrorShortLabel } from './syncError.js'

export const SYNC_FALLBACK_MESSAGE = '지금 동기화를 하지 못했어요. 잠시 후 다시 시도해 주세요.'

// 서버는 시도했으면 구글에서 가져오지 못했어도 성공 응답으로 알린다. 가져왔는지는 synced 로 가린다(API 계약 6.4절).
export const getSyncResult = ({ synced, newResponseCount, errorCode }) => {
  if (synced === true) {
    const toast =
      newResponseCount > 0
        ? `동기화했어요. 새 응답 ${formatCount(newResponseCount)}건을 가져왔어요.`
        : '동기화했어요. 새 응답이 없어요.'
    return { succeeded: true, toast, next: 'reload' }
  }
  const cause = getSyncErrorShortLabel(errorCode)
  return {
    succeeded: false,
    toast: cause ? `동기화에 실패했어요. (${cause})` : '동기화에 실패했어요.',
    next: 'reload',
  }
}

/** @param error ServiceAdminError. 시도하지 못했거나 끝났는지 모르는 경우다 */
export const getSyncFailure = ({ kind, code, status, message }) => {
  // 같은 요청이 진행 중이면 결과는 그 요청이 알리고, 권한을 잃었으면 ServiceAdminGate 가 대시보드로 보낸다.
  if (kind === 'duplicate' || code === 'COMMON-403') return { succeeded: false, toast: null, next: 'stay' }
  if (code === 'EVENT-404') return { succeeded: false, toast: message, next: 'list' }
  if (code === 'ADMIN-409') return { succeeded: false, toast: message, next: 'reload' }
  // 동기화를 끝낸 뒤 작업 기록을 저장하지 못해도 500 이다. 응답은 이미 반영됐을 수 있어 끝났는지 모르는 것으로 본다.
  if (kind === 'unknown' || status >= 500) {
    return { succeeded: false, toast: ADMIN_SYNC_UNKNOWN_MESSAGE, next: 'reload' }
  }
  return { succeeded: false, toast: SYNC_FALLBACK_MESSAGE, next: 'stay' }
}
