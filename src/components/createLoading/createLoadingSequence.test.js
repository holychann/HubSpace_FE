// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CREATE_LOADING_FINISH_DEADLINE_MS,
  CREATE_LOADING_SEGMENTS_MS,
  getNextSegment,
  toFrameSegment,
} from './createLoadingSequence.js'

test('시작 구간이 끝났을 때 아직 응답이 없으면 반복 구간으로 간다', () => {
  assert.equal(getNextSegment('intro', false), 'loop')
})

test('시작 구간이 끝났을 때 이미 완성됐으면 완성 구간으로 간다', () => {
  assert.equal(getNextSegment('intro', true), 'outro')
})

test('반복 구간은 완성될 때까지 되풀이하고, 완성되면 완성 구간으로 간다', () => {
  assert.equal(getNextSegment('loop', false), 'loop')
  assert.equal(getNextSegment('loop', true), 'outro')
})

test('완성 구간 다음은 없다', () => {
  assert.equal(getNextSegment('outro', true), null)
})

test('60fps 파일의 구간 프레임', () => {
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.intro, 60), [0, 60])
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.loop, 60), [60, 132])
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.outro, 60), [132, 192])
})

test('프레임 수는 파일의 fr 을 따른다', () => {
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.loop, 30), [30, 66])
})

test('완성 뒤 마감 시간은 가장 긴 정상 재생(반복 한 번 + 완성 구간)보다 길다', () => {
  const length = ([start, end]) => end - start
  const longestAfterCreated = length(CREATE_LOADING_SEGMENTS_MS.loop) + length(CREATE_LOADING_SEGMENTS_MS.outro)
  assert.ok(CREATE_LOADING_FINISH_DEADLINE_MS > longestAfterCreated)
})
