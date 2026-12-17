import { useCallback, useEffect, useRef } from 'react'
import { listenForDismiss } from './dismissListener'

/**
 * 토글 버튼으로 여는 목록을 바깥 누르기와 Escape 로 닫는다. 조회 항목·표시 항목 선택이 함께 쓴다.
 * containerRef 는 버튼과 목록을 감싼 요소에, toggleRef 는 토글 버튼에 단다.
 * closeAndFocusToggle 은 목록 안의 버튼으로 닫을 때 쓴다. 누른 버튼이 목록과 함께 사라져도 포커스를 잃지 않게 한다.
 * @param {boolean} isOpen
 * @param {() => void} close 바뀌지 않는 함수여야 한다
 */
export function useDismissableList(isOpen, close) {
  const containerRef = useRef(null)
  const toggleRef = useRef(null)

  const closeAndFocusToggle = useCallback(() => {
    close()
    toggleRef.current?.focus()
  }, [close])

  useEffect(() => {
    if (!isOpen) return undefined

    return listenForDismiss({
      doc: document,
      getContainer: () => containerRef.current,
      onDismiss: ({ returnFocus }) => (returnFocus ? closeAndFocusToggle() : close()),
    })
  }, [isOpen, close, closeAndFocusToggle])

  return { containerRef, toggleRef, closeAndFocusToggle }
}
