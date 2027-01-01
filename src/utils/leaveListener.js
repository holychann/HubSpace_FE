// 안에 있던 초점이 떠나면 접히는 상자를, 누르는 도중이 아니라 누름이 끝난 뒤에 접기 위한 이벤트 연결.
// 초점은 누르기 시작할 때 떠난다. 그때 접으면 아래 내용이 올라와, 누르려던 버튼이 손을 떼기 전에 자리를 옮겨 누름이 사라진다.
// document 를 주입받아 node --test 로 검사한다.

// 끌기, 잠긴 버튼, iOS Safari 의 빈 곳처럼 click 이 오지 않는 누름은 손을 떼고 이만큼 지나면 끝난 것으로 본다.
export const PRESS_SETTLE_MS = 300

/**
 * @param doc           이벤트를 들을 document
 * @param getContainer  접힐 상자
 * @param onLeave       접을 때 부른다. 바깥을 누른 click 이면 누른 것이 처리되기 전에 부른다
 * @returns 연결을 푸는 함수
 */
export const listenForLeave = ({
  doc,
  getContainer,
  onLeave,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) => {
  let isPressing = false
  let isLeaving = false
  let timer

  const isInside = (element) => Boolean(element) && Boolean(getContainer()?.contains(element))

  const endPress = () => {
    clearTimer(timer)
    isPressing = false
    if (!isLeaving) return
    isLeaving = false
    onLeave()
  }

  const listeners = {
    // iOS Safari 는 빈 곳을 눌러도 초점이 남을 수 있어, 바깥을 누른 것만으로도 접는다.
    pointerdown: ({ target }) => {
      clearTimer(timer)
      isPressing = true
      isLeaving = !isInside(target)
    },
    pointerup: () => {
      clearTimer(timer)
      timer = setTimer(endPress, PRESS_SETTLE_MS)
    },
    // 화면을 미는 것으로 바뀐 누름이다. 초점이 그대로면 접지 않는다.
    pointercancel: () => {
      if (isInside(doc.activeElement)) isLeaving = false
      endPress()
    },
    click: ({ target }) => {
      if (!isPressing) return
      // 상자의 빈 곳을 눌렀으면 상자가 초점을 되찾는다.
      if (isInside(target)) isLeaving = false
      endPress()
    },
    // 스크롤 막대를 끌면 pointerup 이 오지 않는다. 키를 눌렀으면 앞의 누름은 끝난 것이다.
    keydown: () => {
      isPressing = false
    },
    focusout: ({ target, relatedTarget }) => {
      if (!isInside(target) || isInside(relatedTarget)) return
      // 다른 창이나 탭으로 갔다. 돌아오면 이어서 적는다.
      if (doc.activeElement === target) return
      if (isPressing) isLeaving = true
      else onLeave()
    },
  }

  // 누른 곳이 이벤트를 막아도 듣고, click 이 처리되기 전에 접도록 capture 로 듣는다.
  const entries = Object.entries(listeners)
  entries.forEach(([type, listener]) => doc.addEventListener(type, listener, { capture: true }))
  return () => {
    clearTimer(timer)
    entries.forEach(([type, listener]) => doc.removeEventListener(type, listener, { capture: true }))
  }
}
