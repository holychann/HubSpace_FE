// 이벤트 삭제·종료·이름 수정·파일 변경처럼, 요청한 뒤 끝날 때까지 화면 전체를 막아야 하는 작업의 상태를 맡는다.
// sonner 의 toast() 처럼 어디서나 runWork 로 부르고, App 에 한 번 둔 <WorkOverlay /> 가 이 상태를 그린다.
// 부르는 컴포넌트(삭제되는 카드, 떠나는 페이지)가 사라져도 최소 표시 시간을 지킬 수 있게 컴포넌트 밖에 둔다.

// 이보다 빨리 끝나는 작업은 막기만 하고 화면에는 아무것도 보이지 않는다(번쩍임 방지).
export const SHOW_DELAY_MS = 300
// 한 번 보였으면 이만큼은 유지해 깜빡이듯 사라지지 않게 한다.
export const MIN_VISIBLE_MS = 600
// API 에 응답 시간 제한이 없으므로, 이만큼 지나면 늦어지고 있다고 덧붙인다.
export const SLOW_NOTICE_MS = 15000
export const SLOW_NOTICE = '응답이 평소보다 늦어지고 있어요. 조금만 기다려 주세요.'

const IDLE_STATE = Object.freeze({ active: false, visible: false, slow: false, message: '', detail: null })

/**
 * @param {{ setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout, now?: () => number }} [deps]
 */
export const createWorkOverlayStore = ({
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  now = Date.now,
} = {}) => {
  let state = IDLE_STATE
  const listeners = new Set()

  const setState = (patch) => {
    state = patch === IDLE_STATE ? IDLE_STATE : { ...state, ...patch }
    listeners.forEach((listener) => listener())
  }

  const wait = (ms) => new Promise((resolve) => setTimer(resolve, ms))

  /**
   * 작업이 끝날 때까지 화면 전체를 막는다. 결과를 그대로 돌려주고, 실패하면 같은 오류를 던진다.
   * 오버레이가 걷힌 뒤에 돌아오므로, 성공 토스트나 페이지 이동은 이 함수가 끝난 뒤에 한다.
   * @template T
   * @param {{ message: string, detail?: string | null }} options
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  const run = async ({ message, detail = null }, task) => {
    // 오버레이가 화면을 막고 있으므로 겹쳐 부르는 일은 없어야 한다. 생기면 상태가 꼬이지 않게 거절한다.
    if (state.active) throw new Error('이미 처리 중인 작업이 있습니다.')

    let shownAt = null
    setState({ active: true, visible: false, slow: false, message, detail })
    const showTimer = setTimer(() => {
      shownAt = now()
      setState({ visible: true })
    }, SHOW_DELAY_MS)
    const slowTimer = setTimer(() => setState({ slow: true }), SLOW_NOTICE_MS)

    try {
      return await task()
    } finally {
      clearTimer(showTimer)
      if (shownAt !== null) {
        const remaining = MIN_VISIBLE_MS - (now() - shownAt)
        if (remaining > 0) await wait(remaining)
      }
      clearTimer(slowTimer)
      setState(IDLE_STATE)
    }
  }

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    run,
  }
}

export const workOverlay = createWorkOverlayStore()

/** 화면 전체를 막고 task 를 실행한다. 자세한 동작은 createWorkOverlayStore 의 run 을 본다. */
export const runWork = (options, task) => workOverlay.run(options, task)
