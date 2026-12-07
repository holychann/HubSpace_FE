import { useEffect, useRef } from 'react'
import { useOutletContext } from 'react-router-dom'
import lottie from 'lottie-web/build/player/lottie_light'

// 화면 폭(모바일·데스크탑)과 테마(라이트·다크)에 맞는 영상 하나만 불러온다.
// 다크 영상은 Jitter 'FORM/FILE 데스크탑(used) - 다크'·'FORM/FILE 모바일(used) - 다크'에서 뽑았고, 프레임 구성은 라이트와 같다.
const ANIMATIONS = {
  light: {
    desktop: () => import('../../../assets/animations/form-create-guide.json'),
    mobile: () => import('../../../assets/animations/form-create-guide-mobile.json'),
  },
  dark: {
    desktop: () => import('../../../assets/animations/form-create-guide-dark.json'),
    mobile: () => import('../../../assets/animations/form-create-guide-mobile-dark.json'),
  },
}

export default function FormCreateGuide() {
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
        animation.goToAndStop(
          mobileViewport.matches ? animation.totalFrames - 1 : 300,
          true,
        )
      } else {
        animation.play()
      }
    }

    // 화면 폭이 잇따라 바뀌어 여러 번 불러도 마지막으로 부른 영상만 그린다.
    const loadAnimation = async () => {
      const load = ++latestLoad
      const variant = mobileViewport.matches ? 'mobile' : 'desktop'
      const { default: animationData } = await ANIMATIONS[theme][variant]()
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
  }, [theme])

  return (
    <div
      ref={containerRef}
      className='formCreate-guide'
      role='img'
      aria-label='정보 1, 2, 3에 항목명을 입력하고 이벤트 생성을 누르면 Google Form이 만들어집니다.'
    />
  )
}
