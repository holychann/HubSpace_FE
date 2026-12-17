// node --test 로 실행한다. document 대신 EventTarget 을 넣어 이벤트 연결과 해제를 검사한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listenForDismiss } from './dismissListener.js'

const setup = () => {
  const doc = new EventTarget()
  const inside = { name: 'inside' }
  const outside = { name: 'outside' }
  const dismissals = []
  const stop = listenForDismiss({
    doc,
    getContainer: () => ({ contains: (target) => target === inside }),
    onDismiss: (dismissal) => dismissals.push(dismissal),
  })
  const dispatch = (type, props) => {
    const event = new Event(type)
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value })
    doc.dispatchEvent(event)
  }
  return { doc, inside, outside, dismissals, stop, dispatch }
}

test('바깥을 누르면 닫고 안쪽을 누르면 닫지 않는다', () => {
  const { doc, inside, outside, dismissals, dispatch } = setup()
  doc.activeElement = inside
  dispatch('pointerdown', { target: inside })
  assert.deepEqual(dismissals, [])
  // 누른 곳이 포커스를 받도록, 포커스가 아직 안에 있어도 돌려놓지 않는다.
  dispatch('pointerdown', { target: outside })
  assert.deepEqual(dismissals, [{ returnFocus: false }])
})

test('Escape 만 닫기로 보고 다른 키는 지나친다', () => {
  const { inside, dismissals, dispatch } = setup()
  for (const key of ['Tab', 'Enter', ' ', 'ArrowDown']) dispatch('keydown', { key, target: inside })
  assert.deepEqual(dismissals, [])
  dispatch('keydown', { key: 'Escape', target: inside })
  assert.equal(dismissals.length, 1)
})

test('Escape 로 닫을 때 포커스가 안에 있으면 돌려놓고, 바깥에 있으면 그대로 둔다', () => {
  const { doc, inside, outside, dismissals, dispatch } = setup()
  doc.activeElement = inside
  dispatch('keydown', { key: 'Escape', target: inside })
  assert.deepEqual(dismissals, [{ returnFocus: true }])
  doc.activeElement = outside
  dispatch('keydown', { key: 'Escape', target: outside })
  assert.deepEqual(dismissals, [{ returnFocus: true }, { returnFocus: false }])
})

test('연결을 풀면 더 이상 닫지 않는다', () => {
  const { outside, dismissals, stop, dispatch } = setup()
  stop()
  dispatch('pointerdown', { target: outside })
  dispatch('keydown', { key: 'Escape', target: outside })
  assert.deepEqual(dismissals, [])
})
