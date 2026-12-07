// node --test 로 실행한다. 시계를 대역으로 바꿔 오버레이의 시간 규칙만 검사한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorkOverlayStore,
  MIN_VISIBLE_MS,
  runWork,
  SLOW_NOTICE,
  SLOW_NOTICE_MS,
  workOverlay,
} from './workOverlayStore.js'

const START = { active: false, slow: false, message: '', detail: null }
const OPTIONS = { message: '이벤트를 삭제하고 있어요', detail: '간식행사' }

// 대기 중인 Promise 콜백이 모두 실행될 때까지 기다린다.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

// advanceTo(ms) 는 시각을 ms 까지 옮기며, 기한이 된 타이머를 시각 순서대로 하나씩 실행한다.
const createClock = () => {
  let time = 0
  let seq = 0
  const timers = new Map()

  return {
    now: () => time,
    setTimer: (fn, ms) => {
      seq += 1
      timers.set(seq, { at: time + ms, fn })
      return seq
    },
    clearTimer: (id) => {
      timers.delete(id)
    },
    advanceTo: async (target) => {
      for (;;) {
        await flush()
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= target)
          .sort(([idA, a], [idB, b]) => a.at - b.at || idA - idB)[0]
        if (!due) break
        const [id, timer] = due
        timers.delete(id)
        time = timer.at
        timer.fn()
      }
      time = target
      await flush()
    },
  }
}

const setup = () => {
  const clock = createClock()
  const store = createWorkOverlayStore({
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    now: clock.now,
  })
  const seen = []
  store.subscribe(() => seen.push(store.getState()))
  return { clock, store, seen }
}

// ms 뒤에 value 로 끝나거나 error 로 실패하는 작업
const settleAfter = (clock, ms, { value, error }) => () =>
  new Promise((resolve, reject) => clock.setTimer(() => (error ? reject(error) : resolve(value)), ms))

const track = (promise) => {
  const result = { settled: false }
  promise.then(
    (value) => Object.assign(result, { settled: true, value }),
    (error) => Object.assign(result, { settled: true, error }),
  )
  return result
}

test('시작하자마자 보인다', () => {
  const { clock, store } = setup()
  track(store.run(OPTIONS, settleAfter(clock, 1000, { value: 'ok' })))

  assert.deepEqual(store.getState(), { ...START, active: true, ...OPTIONS })
})

test('금방 끝나도 0.6초까지는 유지하고 결과를 돌려준다', async () => {
  const { clock, store } = setup()
  const run = track(store.run(OPTIONS, settleAfter(clock, 200, { value: 'ok' })))

  await clock.advanceTo(200)
  assert.equal(store.getState().active, true)
  assert.equal(run.settled, false)

  await clock.advanceTo(599)
  assert.equal(store.getState().active, true)
  assert.equal(run.settled, false)

  await clock.advanceTo(600)
  assert.deepEqual(store.getState(), START)
  assert.equal(run.value, 'ok')
})

test('0.6초가 넘게 걸리면 끝나는 즉시 걷힌다', async () => {
  const { clock, store } = setup()
  const run = track(store.run({ message: '이벤트를 종료하고 있어요' }, settleAfter(clock, 2000, { value: 'ok' })))

  assert.equal(store.getState().detail, null)

  await clock.advanceTo(1999)
  assert.equal(store.getState().active, true)

  await clock.advanceTo(2000)
  assert.equal(run.settled, true)
  assert.deepEqual(store.getState(), START)
})

test('금방 실패해도 0.6초까지 유지하고 오류를 그대로 던진다', async () => {
  const { clock, store } = setup()
  const error = new Error('로컬 미리보기 모드에서는 서버 데이터를 생성하거나 삭제할 수 없습니다.')
  const run = track(store.run(OPTIONS, settleAfter(clock, 50, { error })))

  await clock.advanceTo(599)
  assert.equal(store.getState().active, true)
  assert.equal(run.settled, false)

  await clock.advanceTo(600)
  assert.deepEqual(store.getState(), START)
  assert.equal(run.error, error)
})

test('늦게 실패하면 끝나는 즉시 걷히고 오류를 그대로 던진다', async () => {
  const { clock, store } = setup()
  const error = new Error('이벤트 삭제에 실패했습니다.')
  const run = track(store.run(OPTIONS, settleAfter(clock, 1000, { error })))

  await clock.advanceTo(999)
  assert.equal(store.getState().active, true)

  await clock.advanceTo(1000)
  assert.deepEqual(store.getState(), START)
  assert.equal(run.error, error)
})

test('15초가 지나면 늦어짐을 알리고, 끝나면 되돌린다', async () => {
  const { clock, store } = setup()
  const run = track(store.run(OPTIONS, settleAfter(clock, 20000, { value: 'ok' })))

  await clock.advanceTo(14999)
  assert.equal(store.getState().slow, false)
  await clock.advanceTo(15000)
  assert.equal(store.getState().slow, true)

  await clock.advanceTo(20000)
  assert.equal(run.settled, true)
  assert.deepEqual(store.getState(), START)
})

test('작업 중에 또 부르면 거절한다', async () => {
  const { clock, store } = setup()
  track(store.run(OPTIONS, settleAfter(clock, 1000, { value: 'ok' })))
  let secondTaskCalled = false
  const second = track(
    store.run({ message: '이벤트를 종료하고 있어요' }, () => {
      secondTaskCalled = true
      return Promise.resolve('second')
    }),
  )

  await clock.advanceTo(10)
  assert.equal(second.error?.message, '이미 처리 중인 작업이 있습니다.')
  assert.equal(secondTaskCalled, false)
  assert.equal(store.getState().message, OPTIONS.message)
  assert.equal(store.getState().active, true)
})

test('기본 저장소와 runWork 를 내보낸다', () => {
  assert.equal(MIN_VISIBLE_MS, 600)
  assert.equal(SLOW_NOTICE_MS, 15000)
  assert.equal(SLOW_NOTICE, '응답이 평소보다 늦어지고 있어요. 조금만 기다려 주세요.')
  assert.equal(typeof runWork, 'function')
  assert.deepEqual(workOverlay.getState(), START)
})
