import {
  CREATE_LOADING_FINISH_DEADLINE_MS,
  CREATE_LOADING_SEGMENTS_MS,
  getNextSegment,
  toFrameSegment,
} from './createLoadingSequence.js'

// 동작 줄이기 설정에서 완성 장면을 보여주는 시간
export const REDUCED_MOTION_FINISH_DELAY_MS = 600

// 막이 열려 있는 동안 애니메이션을 불러와 구간별로 재생한다. React 밖에 두어 lottie 없이도 테스트할 수 있다.
// 응답이 오면 created() 를, 막이 닫히면 stop() 을 부른다. stop() 뒤에는 onFinish 를 부르지 않는다.
// 파일이 안 오거나 lottie 가 멈춰도 막에 갇히지 않도록, 응답이 온 뒤 마감 시간이 지나면 끝낸다.
export function startCreateLoading({
  lottie,
  loadAnimationData,
  container,
  reducedMotion,
  isCreated,
  onFallback,
  onFinish,
}) {
  let stopped = false
  let finished = false
  let animation = null
  let timer = null
  let deadline = null
  let fallback = false
  // 움직이지 않는 경로(동작 줄이기, 불러오기 실패)에서 완성됐을 때 할 일
  let onCreated = null

  const finish = () => {
    if (stopped || finished) return
    finished = true
    onFinish()
  }

  const startDeadline = () => {
    if (deadline === null) deadline = setTimeout(finish, CREATE_LOADING_FINISH_DEADLINE_MS)
  }

  // 애니메이션을 보여줄 수 없을 때(파일 불러오기 실패, lottie 오류) 스피너와 문구로 바꾸고 완성되면 바로 끝낸다.
  const showFallback = () => {
    if (stopped || fallback) return
    fallback = true
    animation?.pause()
    onFallback(true)
    onCreated = finish
    if (isCreated()) finish()
  }

  const start = async () => {
    let animationData
    try {
      ;({ default: animationData } = await loadAnimationData())
    } catch {
      showFallback()
      return
    }
    if (stopped) return

    let frames
    try {
      frames = {
        intro: toFrameSegment(CREATE_LOADING_SEGMENTS_MS.intro, animationData.fr),
        loop: toFrameSegment(CREATE_LOADING_SEGMENTS_MS.loop, animationData.fr),
        outro: toFrameSegment(CREATE_LOADING_SEGMENTS_MS.outro, animationData.fr),
      }
      animation = lottie.loadAnimation({
        container,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        animationData: structuredClone(animationData),
      })
    } catch {
      showFallback()
      return
    }
    onFallback(false)
    // 데이터 설정 오류와 장면 그리기 오류 모두 'error' 로 온다.
    animation.addEventListener('error', showFallback)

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
        if (fallback) return
        animation.goToAndStop(frames.loop[0], true)
        onCreated = showFinished
        if (isCreated()) showFinished()
      })
      return
    }

    // 구간이 끝날 때마다 응답이 왔는지 보고 반복할지 완성 구간으로 갈지 정한다.
    let current = 'intro'
    animation.addEventListener('complete', () => {
      if (fallback) return
      const next = getNextSegment(current, isCreated())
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

  // 테마가 바뀌어 다시 열릴 때는 이미 완성된 상태일 수 있다.
  if (isCreated()) startDeadline()
  start()

  return {
    created() {
      if (stopped) return
      startDeadline()
      onCreated?.()
    },
    stop() {
      stopped = true
      onCreated = null
      clearTimeout(timer)
      clearTimeout(deadline)
      animation?.destroy()
    },
  }
}
