import { useEffect, useRef, useState } from 'react'
import lottie from 'lottie-web/build/player/lottie_svg'
import LoadingSpinner from '../loadingSpinner/LoadingSpinner'
import { CREATE_LOADING_SEGMENTS_MS, getNextSegment, toFrameSegment } from './createLoadingSequence'
import './CreateLoadingOverlay.css'

// 이벤트 생성 중 화면을 덮는 막. 신청자 점이 모여 조회 페이지가 만들어지는 Jitter 애니메이션을 구간별로 재생한다.
// 파일은 Jitter "이벤트 생성 로딩 (초안)"의 '… (내보내기·투명)' 아트보드에서 뽑았다. 글자는 도형으로 들어 있다.
const ANIMATIONS = {
  light: () => import('../../assets/animations/event-create-loading.json'),
  dark: () => import('../../assets/animations/event-create-loading-dark.json'),
}

// 애니메이션 안의 글자는 화면 낭독기가 읽지 못하므로 같은 뜻의 문구를 따로 둔다. 불러오기에 실패하면 이 문구를 보여준다.
const CAPTIONS = {
  creating: '조회 페이지가 만들어지고 있어요',
  created: '조회 페이지가 만들어졌어요',
}

// 동작 줄이기 설정에서 완성 장면을 보여주는 시간
const REDUCED_MOTION_FINISH_DELAY_MS = 600

export default function CreateLoadingOverlay({ status, theme, onFinish }) {
  const containerRef = useRef(null)
  const statusRef = useRef(status)
  const onFinishRef = useRef(onFinish)
  // 움직이지 않는 경로(동작 줄이기, 불러오기 실패)에서 완성됐을 때 할 일
  const onCreatedRef = useRef(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const isOpen = status !== 'idle'

  useEffect(() => {
    statusRef.current = status
    onFinishRef.current = onFinish
  })

  // 누른 순간 바로 보이도록 화면에 들어올 때 미리 불러 둔다. 실패하면 열 때 다시 시도한다.
  useEffect(() => {
    ANIMATIONS[theme]().catch(() => {})
  }, [theme])

  useEffect(() => {
    if (!isOpen) return undefined

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let active = true
    let finished = false
    let animation = null
    let timer = null

    // 막이 닫힌 뒤(요청 실패, 화면 이동)에는 부르지 않고, 열린 동안 한 번만 부른다.
    const finish = () => {
      if (!active || finished) return
      finished = true
      onFinishRef.current?.()
    }

    const start = async () => {
      let animationData
      try {
        ;({ default: animationData } = await ANIMATIONS[theme]())
      } catch {
        if (!active) return
        setLoadFailed(true)
        onCreatedRef.current = finish
        if (statusRef.current === 'created') finish()
        return
      }
      if (!active) return
      setLoadFailed(false)

      const frames = {
        intro: toFrameSegment(CREATE_LOADING_SEGMENTS_MS.intro, animationData.fr),
        loop: toFrameSegment(CREATE_LOADING_SEGMENTS_MS.loop, animationData.fr),
        outro: toFrameSegment(CREATE_LOADING_SEGMENTS_MS.outro, animationData.fr),
      }

      animation = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        animationData: structuredClone(animationData),
      })

      // 동작 줄이기: 빈 틀 장면에 멈춰 있다가, 완성되면 마지막 장면을 잠깐 보여주고 넘어간다.
      if (reducedMotion) {
        let shown = false
        const showFinished = () => {
          if (shown) return
          shown = true
          animation.goToAndStop(frames.outro[1] - 1, true)
          timer = setTimeout(finish, REDUCED_MOTION_FINISH_DELAY_MS)
        }
        animation.addEventListener('DOMLoaded', () => {
          animation.goToAndStop(frames.loop[0], true)
          onCreatedRef.current = showFinished
          if (statusRef.current === 'created') showFinished()
        })
        return
      }

      // 구간이 끝날 때마다 응답이 왔는지 보고 반복할지 완성 구간으로 갈지 정한다.
      let current = 'intro'
      animation.addEventListener('complete', () => {
        const next = getNextSegment(current, statusRef.current === 'created')
        if (!next) {
          finish()
          return
        }
        current = next
        animation.playSegments(frames[next], true)
      })
      animation.addEventListener('DOMLoaded', () => {
        animation.playSegments(frames.intro, true)
      })
    }

    start()

    return () => {
      active = false
      onCreatedRef.current = null
      clearTimeout(timer)
      animation?.destroy()
    }
  }, [isOpen, theme])

  useEffect(() => {
    if (status === 'created') onCreatedRef.current?.()
  }, [status])

  if (!isOpen) return null

  return (
    <div className='createLoading' role='status'>
      {loadFailed && <LoadingSpinner size={48} className='createLoading__spinner' />}
      <div
        ref={containerRef}
        className={`createLoading__animation ${loadFailed ? 'createLoading__animation--hidden' : ''}`}
        aria-hidden='true'
      />
      <span className={`createLoading__caption ${loadFailed ? '' : 'createLoading__caption--hidden'}`}>
        {CAPTIONS[status]}
      </span>
    </div>
  )
}
