// 서비스 관리 게이트가 보일 화면을 정한다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// 'signedOut'(로그인 화면으로) | 'denied'(대시보드로) | 'open'(관리 화면) | 'failed'(다시 시도 안내) | 'checking'(확인 중)
export const getServiceAdminGateView = ({ isAdmin, status }) => {
  if (status === 'signedOut') return 'signedOut'
  if (isAdmin === false) return 'denied'
  if (isAdmin === true) return 'open'
  return status === 'error' ? 'failed' : 'checking'
}
