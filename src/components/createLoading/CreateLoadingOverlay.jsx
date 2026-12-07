import { useEffect, useRef, useState } from 'react'
import lottie from 'lottie-web/build/player/lottie_svg'
import LoadingSpinner from '../loadingSpinner/LoadingSpinner'
import { startCreateLoading } from './createLoadingPlayer'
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

export default function CreateLoadingOverlay({ status, theme, onFinish }) {
  const containerRef = useRef(null)
  const statusRef = useRef(status)
  const onFinishRef = useRef(onFinish)
  const playerRef = useRef(null)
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

    const player = startCreateLoading({
      lottie,
      loadAnimationData: ANIMATIONS[theme],
      container: containerRef.current,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      isCreated: () => statusRef.current === 'created',
      onFallback: setLoadFailed,
      // 막이 닫힌 뒤(요청 실패, 화면 이동)에는 부르지 않고, 열린 동안 한 번만 부른다.
      onFinish: () => onFinishRef.current?.(),
    })
    playerRef.current = player

    return () => {
      playerRef.current = null
      player.stop()
    }
  }, [isOpen, theme])

  useEffect(() => {
    if (status === 'created') playerRef.current?.created()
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
