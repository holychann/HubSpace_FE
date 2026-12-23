import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  changeSearchText,
  createSearchInput,
  endComposition,
  getPendingQuery,
  startComposition,
  syncSearchInput,
  toSearchQuery,
} from './memberSearchInput.js'

const at = (q, locationKey = 'first') => ({ q, locationKey })

test('검색어는 앞뒤 공백을 뗀 뒤 100자까지 쓴다', () => {
  assert.equal(toSearchQuery(null), '')
  assert.equal(toSearchQuery('  김민서 '), '김민서')
  assert.equal(toSearchQuery(`  ${'가'.repeat(120)}`), '가'.repeat(100))
})

test('입력하면 찾을 검색어가 생기고, 주소와 같거나 공백만 다르면 생기지 않는다', () => {
  const input = createSearchInput(at('김'))
  assert.equal(getPendingQuery(input), null)
  assert.equal(getPendingQuery(changeSearchText(input, 'kim', false)), 'kim')
  assert.equal(getPendingQuery(changeSearchText(input, '김 ', false)), null)
  // 지우면 전체 목록으로 돌아간다.
  assert.equal(getPendingQuery(changeSearchText(input, '', false)), '')
})

test('한글을 조합하는 동안은 찾지 않고, 조합이 끝나면 끝난 글자로 찾는다', () => {
  let input = startComposition(createSearchInput(at('')))
  for (const text of ['ㄱ', '기', '김']) {
    input = changeSearchText(input, text, true)
    assert.equal(input.text, text)
    assert.equal(getPendingQuery(input), null)
  }

  input = endComposition(input, '김')
  assert.equal(getPendingQuery(input), '김')
})

test('이미 친 글자가 있어도 다음 글자를 조합하기 시작하면 찾기를 미룬다', () => {
  let input = changeSearchText(createSearchInput(at('')), 'kim', false)
  assert.equal(getPendingQuery(input), 'kim')
  input = startComposition(input)
  assert.equal(getPendingQuery(input), null)
  input = endComposition(changeSearchText(input, 'kim민', true), 'kim민')
  assert.equal(getPendingQuery(input), 'kim민')
})

test('조합 중에 탭을 바꾸면 조합하던 글자가 아니라 확정된 글자를 쓴다', () => {
  let input = startComposition(changeSearchText(createSearchInput(at('')), '김민', false))
  input = changeSearchText(input, '김민ㅅ', true)
  assert.equal(toSearchQuery(input.committed), '김민')
})

test('조합이 끝났다는 이벤트를 놓쳐도 다음 입력부터 다시 찾는다', () => {
  const input = startComposition(createSearchInput(at('')))
  assert.equal(getPendingQuery(changeSearchText(input, 'kim', false)), 'kim')
})

test('뒤로·앞으로 가면 검색어가 같아도 기다리던 입력을 버리고 주소를 따른다', () => {
  const typed = changeSearchText(createSearchInput(at('')), '김민서', false)
  const restored = syncSearchInput(typed, { ...at('', 'second'), navigationType: 'POP' })
  assert.equal(restored.text, '')
  assert.equal(getPendingQuery(restored), null)
})

test('입력해서 바뀐 주소(REPLACE)면 그사이 더 친 글자를 지킨다', () => {
  const typed = changeSearchText(createSearchInput(at('')), '김민서', false)
  const synced = syncSearchInput(typed, { ...at('김민', 'second'), navigationType: 'REPLACE' })
  assert.equal(synced.text, '김민서')
  assert.equal(getPendingQuery(synced), '김민서')
})

test('탭이나 페이지를 누른 이동(PUSH)은 검색어가 바뀔 때만 주소를 따른다', () => {
  const typed = changeSearchText(createSearchInput(at('')), '김민서', false)
  const samePageQuery = syncSearchInput(typed, { ...at('', 'second'), navigationType: 'PUSH' })
  assert.equal(getPendingQuery(samePageQuery), '김민서')
  const changed = syncSearchInput(typed, { ...at('이도윤', 'third'), navigationType: 'PUSH' })
  assert.equal(changed.text, '이도윤')
  assert.equal(getPendingQuery(changed), null)
})

test('주소가 그대로면 같은 상태를 돌려주어 다시 그리지 않는다', () => {
  const typed = changeSearchText(createSearchInput(at('')), '김', false)
  assert.equal(syncSearchInput(typed, { ...at(''), navigationType: 'POP' }), typed)
})
