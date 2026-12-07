// node --test 로 실행한다. lottie 대신 이벤트를 직접 내보내는 가짜를 쓴다.
import { afterEach, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { REDUCED_MOTION_FINISH_DELAY_MS, startCreateLoading } from './createLoadingPlayer.js'
import { CREATE_LOADING_FINISH_DEADLINE_MS } from './createLoadingSequence.js'

const ANIMATION_DATA = { fr: 60 }

// 60fps 에서 시작·반복·완성 구간의 프레임
const INTRO = [0, 60]
const LOOP = [60, 132]
const OUTRO = [132, 192]

// 애니메이션 파일 불러오기(Promise)가 끝나기를 기다린다
const flush = () => nextTurn()

function createFakeLottie() {
  const fake = { animation: null }
  fake.loadAnimation = (options) => {
    const listeners = {}
    fake.animation = {
      options,
      played: [],
      stoppedAt: [],
      paused: false,
      destroyed: false,
      addEventListener(name, callback) {
        ;(listeners[name] ??= []).push(callback)
      },
      emit(name, event) {
        for (const callback of listeners[name] ?? []) callback(event)
      },
      playSegments(segment) {
        this.played.push(segment)
      },
      goToAndStop(frame) {
        this.stoppedAt.push(frame)
      },
      pause() {
        this.paused = true
      },
      destroy() {
        this.destroyed = true
      },
    }
    return fake.animation
  }
  return fake
}

function start({ lottie = createFakeLottie(), loadAnimationData, reducedMotion = false } = {}) {
  const state = { created: false, finished: 0, fallback: [] }
  const player = startCreateLoading({
    lottie,
    loadAnimationData: loadAnimationData ?? (() => Promise.resolve({ default: ANIMATION_DATA })),
    container: {},
    reducedMotion,
    isCreated: () => state.created,
    onFallback: (shown) => state.fallback.push(shown),
    onFinish: () => {
      state.finished += 1
    },
  })
  const markCreated = () => {
    state.created = true
    player.created()
  }
  return { lottie, player, state, markCreated }
}

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] })
})

afterEach(() => {
  mock.timers.reset()
})

test('시작 구간 안에 완성되면 반복 없이 완성 구간을 재생하고 한 번만 끝낸다', async () => {
  const { lottie, state, markCreated } = start()
  await flush()
  const { animation } = lottie

  animation.emit('DOMLoaded')
  assert.deepEqual(animation.played, [INTRO])

  markCreated()
  animation.emit('complete')
  assert.deepEqual(animation.played, [INTRO, OUTRO])
  assert.equal(state.finished, 0)

  animation.emit('complete')
  assert.equal(state.finished, 1)

  mock.timers.tick(60_000)
  assert.equal(state.finished, 1)
})

test('응답이 오기 전에는 반복 구간을 되풀이한다', async () => {
  const { lottie, state } = start()
  await flush()
  const { animation } = lottie

  animation.emit('DOMLoaded')
  animation.emit('complete')
  animation.emit('complete')
  assert.deepEqual(animation.played, [INTRO, LOOP, LOOP])
  assert.equal(state.finished, 0)
})

test('막이 닫힌 뒤에는 애니메이션을 지우고 끝내지 않는다', async () => {
  const { lottie, player, state, markCreated } = start()
  await flush()
  const { animation } = lottie
  animation.emit('DOMLoaded')

  player.stop()
  assert.equal(animation.destroyed, true)

  markCreated()
  animation.emit('complete')
  animation.emit('complete')
  mock.timers.tick(60_000)
  assert.equal(state.finished, 0)
})

test('애니메이션 파일을 불러오지 못하면 대체 화면을 보이고, 완성되면 바로 끝낸다', async () => {
  const { state, markCreated } = start({ loadAnimationData: () => Promise.reject(new Error('chunk')) })
  await flush()
  assert.deepEqual(state.fallback, [true])
  assert.equal(state.finished, 0)

  markCreated()
  assert.equal(state.finished, 1)
})

test('동작 줄이기에서는 반복 첫 장면에 멈춰 있다가, 완성되면 마지막 장면을 잠깐 보이고 끝낸다', async () => {
  const { lottie, state, markCreated } = start({ reducedMotion: true })
  await flush()
  const { animation } = lottie

  animation.emit('DOMLoaded')
  assert.deepEqual(animation.played, [])
  assert.deepEqual(animation.stoppedAt, [LOOP[0]])

  markCreated()
  assert.deepEqual(animation.stoppedAt, [LOOP[0], OUTRO[1] - 1])
  mock.timers.tick(REDUCED_MOTION_FINISH_DELAY_MS - 1)
  assert.equal(state.finished, 0)
  mock.timers.tick(1)
  assert.equal(state.finished, 1)
})

test('애니메이션 파일이 오지 않아도 완성 뒤 마감 시간이 지나면 끝낸다', async () => {
  const { state, markCreated } = start({ loadAnimationData: () => new Promise(() => {}) })
  await flush()

  markCreated()
  mock.timers.tick(CREATE_LOADING_FINISH_DEADLINE_MS - 1)
  assert.equal(state.finished, 0)
  mock.timers.tick(1)
  assert.equal(state.finished, 1)
})

test('이미 완성된 채로 다시 열려도(테마 변경) 마감 시간이 걸린다', async () => {
  const lottie = createFakeLottie()
  const state = { finished: 0 }
  startCreateLoading({
    lottie,
    loadAnimationData: () => new Promise(() => {}),
    container: {},
    reducedMotion: false,
    isCreated: () => true,
    onFallback: () => {},
    onFinish: () => {
      state.finished += 1
    },
  })
  await flush()

  mock.timers.tick(CREATE_LOADING_FINISH_DEADLINE_MS)
  assert.equal(state.finished, 1)
})

test('lottie 가 애니메이션을 만들지 못하면 대체 화면을 보이고, 완성되면 바로 끝낸다', async () => {
  const lottie = createFakeLottie()
  lottie.loadAnimation = () => {
    throw new Error('bad data')
  }
  const { state, markCreated } = start({ lottie })
  await flush()
  assert.deepEqual(state.fallback, [true])

  markCreated()
  assert.equal(state.finished, 1)
})

test('재생 중 lottie 오류가 나면 멈추고 대체 화면을 보이며, 완성되면 바로 끝낸다', async () => {
  const { lottie, state, markCreated } = start()
  await flush()
  const { animation } = lottie
  animation.emit('DOMLoaded')

  animation.emit('error', new Error('render'))
  assert.equal(animation.paused, true)
  assert.deepEqual(state.fallback, [false, true])

  markCreated()
  assert.equal(state.finished, 1)
})
