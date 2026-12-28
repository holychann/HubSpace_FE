import { useEffect, useRef } from 'react'
import { useOutletContext } from 'react-router-dom'
import lottie from 'lottie-web/build/player/lottie_svg'

// 파일로 만들기와 시트로 만들기 화면의 안내 영상. 한 번 재생하고 마지막 장면에 멈춘다. 틀은 CsvCreatePage.css 의 csvCreate-guide 다.
// 화면 폭(모바일·데스크탑)과 테마(라이트·다크)에 맞는 영상 하나만 불러온다.
// animations 는 { light, dark } 마다 { desktop, mobile } 영상을 불러오는 함수다. 렌더마다 새로 만들지 않고 컴포넌트 밖에 둔다.
export default function CreateGuide({ animations, label }) {
  const containerRef = useRef(null)
  // 테마는 AdminLayout 이 Outlet 으로 넘긴다. 그 밖에서 그리면 라이트로 둔다.
  const theme = useOutletContext()?.theme === 'dark' ? 'dark' : 'light'

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const mobileViewport = window.matchMedia('(max-width: 767px)')
    let animation
    let latestLoad = 0

    const updatePlayback = () => {
      if (!animation) return
      if (reducedMotion.matches) {
        animation.goToAndStop(animation.totalFrames - 1, true)
      } else {
        animation.play()
      }
    }

    // 화면 폭이 잇따라 바뀌어 여러 번 불러도 마지막으로 부른 영상만 그린다.
    const loadAnimation = async () => {
      const load = ++latestLoad
      const variant = mobileViewport.matches ? 'mobile' : 'desktop'
      const { default: animationData } = await animations[theme][variant]()
      if (load !== latestLoad) return

      animation?.destroy()
      animation = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop: false,
        autoplay: !reducedMotion.matches,
        animationData: structuredClone(animationData),
      })
      animation.addEventListener('DOMLoaded', updatePlayback)
    }

    // 영상을 불러오지 못하면 틀만 비워 둔다.
    const reloadAnimation = () => {
      loadAnimation().catch(() => {})
    }

    reloadAnimation()
    mobileViewport.addEventListener('change', reloadAnimation)
    reducedMotion.addEventListener('change', updatePlayback)

    return () => {
      latestLoad += 1
      mobileViewport.removeEventListener('change', reloadAnimation)
      reducedMotion.removeEventListener('change', updatePlayback)
      animation?.destroy()
    }
  }, [animations, theme])

  return <div ref={containerRef} className='csvCreate-guide' role='img' aria-label={label} />
}
