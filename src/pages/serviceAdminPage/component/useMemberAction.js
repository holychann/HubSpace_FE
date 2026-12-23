import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { getActionFailure, getActionSuccess } from '../utils/memberActionResult'

// 읽을 문장이 길어 기본(2초)보다 오래 보여 준다.
export const FAILURE_TOAST_DURATION_MS = 4000

/**
 * 관리자 조치 모달 하나의 요청과 결과 처리를 맡는다. 결과마다 할 일은 memberActionResult.js 가 정한다.
 * @param action    'lock' | 'unlock' | 'withdraw' | 'close'
 * @param onFinish  모달을 닫아야 할 때 부른다. 'reload'(상세를 다시 부름) | 'list'(목록으로)를 넘긴다
 * @param onRefresh 모달을 둔 채 회원 정보를 새로 읽어야 할 때 부른다. 탈퇴 처리에만 쓴다
 */
export const useMemberAction = (action, onFinish, onRefresh) => {
  const [isProcessing, setIsProcessing] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const isMountedRef = useRef(false)
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const submit = async (send) => {
    setIsProcessing(true)
    setErrorMessage(null)

    const { succeeded, next, toast: message, inline, refresh } = await send().then(
      () => ({ succeeded: true, ...getActionSuccess(action) }),
      (error) => ({ succeeded: false, ...getActionFailure(action, error) }),
    )
    // 기다리는 동안 뒤로 가기로 화면을 떠났으면 결과만 알리고, 지금 보고 있는 화면은 옮기지 않는다.
    const isMounted = isMountedRef.current
    const toastMessage = message ?? (isMounted ? null : inline)
    if (toastMessage && succeeded) toast.success(toastMessage)
    else if (toastMessage) toast.error(toastMessage, { duration: FAILURE_TOAST_DURATION_MS })
    if (!isMounted) return

    if (next === 'stay') {
      setIsProcessing(false)
      setErrorMessage(inline ?? null)
      if (refresh) onRefresh?.()
      return
    }
    onFinish(next)
  }

  return { isProcessing, errorMessage, submit }
}
