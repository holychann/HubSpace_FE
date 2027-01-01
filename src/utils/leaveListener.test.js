// node --test 로 실행한다. document 대신 EventTarget 을 넣어 언제 접는지 검사한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listenForLeave, PRESS_SETTLE_MS } from './leaveListener.js'

const setup = () => {
  const doc = new EventTarget()
  const input = { name: 'input' }
  const blank = { name: 'blank' }
  const outside = { name: 'outside' }
  doc.activeElement = input
  const timers = new Map()
  let leaveCount = 0
  const stop = listenForLeave({
    doc,
    getContainer: () => ({ contains: (target) => target === input || target === blank }),
    onLeave: () => {
      leaveCount += 1
    },
    setTimer: (callback, ms) => {
      const id = timers.size + 1
      timers.set(id, { callback, ms })
      return id
    },
    clearTimer: (id) => timers.delete(id),
  })
  const dispatch = (type, props = {}) => {
    const event = new Event(type)
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value })
    doc.dispatchEvent(event)
  }
  // 초점이 떠난다. 다른 창으로 갈 때와 달리 activeElement 가 바뀐 뒤다.
  const blur = (relatedTarget = null) => {
    doc.activeElement = relatedTarget
    dispatch('focusout', { target: input, relatedTarget })
  }
  const runTimers = () => {
    const pending = [...timers.values()]
    timers.clear()
    pending.forEach(({ callback }) => callback())
    return pending.map(({ ms }) => ms)
  }
  return { doc, input, blank, outside, stop, dispatch, blur, runTimers, getLeaveCount: () => leaveCount }
}

test('바깥을 누르면 초점이 떠날 때가 아니라 click 때 한 번 접는다', () => {
  const { outside, dispatch, blur, runTimers, getLeaveCount } = setup()
  dispatch('pointerdown', { target: outside })
  blur(outside)
  dispatch('pointerup', { target: outside })
  assert.equal(getLeaveCount(), 0)
  dispatch('click', { target: outside })
  assert.equal(getLeaveCount(), 1)
  assert.deepEqual(runTimers(), [])
  assert.equal(getLeaveCount(), 1)
})

test('click 이 오지 않는 누름은 손을 떼고 조금 뒤에 접는다', () => {
  const { outside, dispatch, runTimers, getLeaveCount } = setup()
  // iOS Safari 의 빈 곳처럼 초점이 떠나지 않아도 접는다.
  dispatch('pointerdown', { target: outside })
  assert.deepEqual(runTimers(), [])
  dispatch('pointerup', { target: outside })
  assert.equal(getLeaveCount(), 0)
  assert.deepEqual(runTimers(), [PRESS_SETTLE_MS])
  assert.equal(getLeaveCount(), 1)
})

test('Tab 처럼 누르지 않고 초점이 떠나면 바로 접는다', () => {
  const { outside, dispatch, blur, getLeaveCount } = setup()
  dispatch('keydown', { target: outside })
  blur(outside)
  assert.equal(getLeaveCount(), 1)
})

test('안에서 초점을 옮기거나 다른 창으로 가면 접지 않는다', () => {
  const { doc, input, blank, dispatch, blur, getLeaveCount } = setup()
  blur(blank)
  doc.activeElement = input
  dispatch('focusout', { target: input, relatedTarget: null })
  assert.equal(getLeaveCount(), 0)
})

test('상자의 빈 곳을 누르면 초점이 잠깐 떠나도 접지 않는다', () => {
  const { blank, dispatch, blur, runTimers, getLeaveCount } = setup()
  dispatch('pointerdown', { target: blank })
  dispatch('pointerup', { target: blank })
  blur()
  dispatch('click', { target: blank })
  runTimers()
  assert.equal(getLeaveCount(), 0)
})

test('안에서 끌기 시작해 바깥에서 놓아도 접지 않는다', () => {
  const { input, outside, dispatch, runTimers, getLeaveCount } = setup()
  dispatch('pointerdown', { target: input })
  dispatch('pointerup', { target: outside })
  dispatch('click', { target: outside })
  runTimers()
  assert.equal(getLeaveCount(), 0)
})

test('바깥을 밀어 화면을 스크롤하면 초점이 남아 있는 동안 접지 않는다', () => {
  const { outside, dispatch, blur, getLeaveCount } = setup()
  dispatch('pointerdown', { target: outside })
  dispatch('pointercancel', { target: outside })
  assert.equal(getLeaveCount(), 0)
  dispatch('pointerdown', { target: outside })
  blur()
  dispatch('pointercancel', { target: outside })
  assert.equal(getLeaveCount(), 1)
})

test('손을 뗀 것을 알 수 없는 누름 뒤에도 Tab 으로 떠나면 접는다', () => {
  const { input, outside, dispatch, blur, getLeaveCount } = setup()
  // 스크롤 막대를 끌면 pointerup 이 오지 않는다.
  dispatch('pointerdown', { target: outside })
  dispatch('keydown', { target: input })
  blur(outside)
  assert.equal(getLeaveCount(), 1)
})

test('키보드로 다른 버튼을 눌러 생긴 click 은 누름으로 보지 않는다', () => {
  const { outside, dispatch, getLeaveCount } = setup()
  dispatch('click', { target: outside })
  assert.equal(getLeaveCount(), 0)
})

test('연결을 풀면 더는 접지 않고 기다리던 것도 버린다', () => {
  const { outside, stop, dispatch, blur, runTimers, getLeaveCount } = setup()
  dispatch('pointerdown', { target: outside })
  dispatch('pointerup', { target: outside })
  stop()
  assert.deepEqual(runTimers(), [])
  blur(outside)
  dispatch('click', { target: outside })
  assert.equal(getLeaveCount(), 0)
})
