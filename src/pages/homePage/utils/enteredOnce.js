import { useEffect, useState } from 'react'

// 요소가 화면에 처음 들어왔는지 알려 준다. 한 번 들어오면 계속 true 다. 등장 애니메이션을 한 번만 재생할 때 쓴다.
// 동작 줄이기 설정이거나 IntersectionObserver 가 없으면 처음부터 true 라서, 애니메이션 없이 완성된 상태를 보인다.
// rootMargin 으로 화면 아래쪽을 줄이면(예: '0px 0px -25% 0px') 요소가 그만큼 더 올라왔을 때 들어온 것으로 본다.
// threshold 를 높이면 요소가 화면보다 클 때 영영 들어오지 않을 수 있으니, 화면보다 작은 요소에만 쓴다.
export function useEnteredOnce(ref, { threshold = 0, rootMargin = '0px' } = {}) {
  // 첫 렌더링부터 값이 정해져 있어야 숨겼다 보이는 요소가 깜빡이지 않는다.
  const [entered, setEntered] = useState(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    return reduceMotion || !('IntersectionObserver' in window)
  })

  useEffect(() => {
    if (entered) return undefined

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setEntered(true)
      },
      { threshold, rootMargin },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [entered, ref, threshold, rootMargin])

  return entered
}
