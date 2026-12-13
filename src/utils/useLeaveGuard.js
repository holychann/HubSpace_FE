import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import {
  resetAllowLeaveOnPageShow,
  shouldBlockNavigation,
  warnBeforeUnload,
} from './leaveGuard'

/**
 * 저장하지 않은 내용이 있으면 화면을 떠나지 못하게 막는다. 생성·수정 화면이 함께 쓴다.
 * 앱 안의 이동은 blocker 로 멈춰 두므로 화면이 blocker.state === 'blocked' 일 때 확인 모달을 띄우고,
 * 새로고침·탭 닫기처럼 라우터 밖에서 떠날 때는 브라우저 확인창이 뜬다.
 * 저장·생성에 성공해 화면을 스스로 옮길 때는 이동 직전에 allowLeaveRef.current = true 로 풀어 준다.
 * @param {boolean} hasChanges 저장하지 않은 내용이 있는지
 * @param {typeof shouldBlockNavigation} shouldBlock 막지 않을 이동이 따로 있는 화면만 넘긴다. 바뀌지 않는 함수여야 한다
 */
export function useLeaveGuard(hasChanges, shouldBlock = shouldBlockNavigation) {
  const allowLeaveRef = useRef(false)

  const shouldBlockLeave = useCallback(
    ({ currentLocation, nextLocation }) =>
      shouldBlock({
        hasChanges,
        allowLeave: allowLeaveRef.current,
        currentLocation,
        nextLocation,
      }),
    [hasChanges, shouldBlock],
  )
  const blocker = useBlocker(shouldBlockLeave)

  // 멈춰 둔 사이에 지킬 내용이 없어지면 확인 모달을 닫는다.
  useEffect(() => {
    if (blocker.state === 'blocked' && !hasChanges) {
      blocker.reset?.()
    }
  }, [blocker, hasChanges])

  useEffect(() => {
    if (!hasChanges) return

    const handleBeforeUnload = (e) => warnBeforeUnload(e, { allowLeave: allowLeaveRef.current })

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasChanges])

  useEffect(() => {
    const handlePageShow = (e) => resetAllowLeaveOnPageShow(e, allowLeaveRef)

    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  return { blocker, allowLeaveRef }
}
