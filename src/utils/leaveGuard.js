// 저장하지 않은 내용이 있는 화면을 떠날 때의 판단. 생성·수정 화면이 useLeaveGuard 로 함께 쓴다.
// 브라우저 전역에 기대지 않아 node --test 로 검증한다.

// 저장하지 않은 변경 사항이 있을 때만 다른 주소로의 이동을 막는다.
export const shouldBlockNavigation = ({
  hasChanges,
  allowLeave = false,
  currentLocation,
  nextLocation,
}) => {
  if (allowLeave || !hasChanges) return false
  return (
    currentLocation.pathname !== nextLocation.pathname ||
    currentLocation.search !== nextLocation.search ||
    currentLocation.hash !== nextLocation.hash
  )
}

// beforeunload 처리. 새로고침·탭 닫기·다른 사이트로의 이동 직전에 브라우저 확인창을 띄운다.
// 저장·생성에 성공했거나 Google 권한 화면으로 보내는 것처럼 화면이 스스로 떠나는 중(allowLeave)이면 띄우지 않는다.
export const warnBeforeUnload = (event, { allowLeave = false } = {}) => {
  if (allowLeave) return
  event.preventDefault()
  event.returnValue = ''
}

// 외부 페이지(Google 권한 화면 등)로 떠났다가 브라우저 뒤로 가기(bfcache)로 돌아오면
// 떠나기 직전에 켜 둔 allowLeave 를 되돌려 초안 이탈 보호가 다시 동작하게 한다.
export const resetAllowLeaveOnPageShow = (event, allowLeaveRef) => {
  if (event?.persisted) {
    allowLeaveRef.current = false
  }
}
