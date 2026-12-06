// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitChatViewport } from './chatViewport.js'

// 목록 창을 뺀 구간의 나머지 높이(채팅 창 머리글과 테두리)
const REST = 63

test('화면이 충분히 높으면 목록 창은 가장 큰 높이까지만 커진다', () => {
  assert.equal(fitChatViewport(760, REST), 392)
})

test('화면이 낮으면 남는 높이만큼 목록 창을 줄인다', () => {
  assert.equal(fitChatViewport(300, REST), 237)
})

test('가장 작은 높이로 딱 들어가는 화면까지는 고정할 수 있다', () => {
  assert.equal(fitChatViewport(267, REST), 204)
})

test('가장 작게 줄여도 구간이 화면에 들어가지 않으면 고정할 높이가 없다', () => {
  assert.equal(fitChatViewport(266, REST), null)
})
