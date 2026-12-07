// node --test 로 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitChatViewport, fitHeroPeek } from './chatViewport.js'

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

// 구간 내용(채팅 창)의 높이
const CONTENT = 455

test('구간 내용 위 빈 높이에서 48px 를 남기고 첫 화면에 겹친다', () => {
  // 화면 828 에서 내용 455 를 빼면 위아래로 186.5 씩 남는다.
  assert.equal(fitHeroPeek(828, CONTENT), 138)
})

test('화면이 높아도 가장 큰 높이까지만 겹친다', () => {
  assert.equal(fitHeroPeek(1008, CONTENT), 160)
})

test('빈 높이가 48px 를 넘어야 겹치기 시작한다', () => {
  assert.equal(fitHeroPeek(551, CONTENT), 0)
  assert.equal(fitHeroPeek(553, CONTENT), 1)
})

test('빈 높이가 48px 보다 작으면 겹치지 않는다', () => {
  assert.equal(fitHeroPeek(500, CONTENT), 0)
})
