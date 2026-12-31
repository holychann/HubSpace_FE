import { useEffect, useRef } from 'react'

// 파일이나 시트를 고른 뒤 새로 펼친 칸이 화면 아래에 가려 있으면, '조회에 사용할 정보'까지 보일 만큼만 내린다.
// 처음 펼칠 때 한 번만 움직이고, 이미 다 보이면 움직이지 않는다.
export function useRevealDetails(showsDetails) {
  const detailsRef = useRef(null)
  useEffect(() => {
    if (!showsDetails) return
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    detailsRef.current
      ?.querySelector('.csvColumnSelect__header')
      ?.scrollIntoView({ block: 'nearest', behavior: isReduced ? 'auto' : 'smooth' })
  }, [showsDetails])
  return detailsRef
}
