import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createUserSearchData } from './userSearchData.js'

test('빈 입력칸으로 시작하고, 돌아왔으면 넣었던 값에서 시작한다', () => {
  assert.deepEqual(createUserSearchData(['이름', '학번'], undefined), { 이름: '', 학번: '' })
  assert.deepEqual(createUserSearchData(['이름', '학번'], { 이름: '김리스트', 학번: 24, 소속: '컴퓨터' }), {
    이름: '김리스트',
    학번: '',
  })
})

test('항목 이름이 객체의 기본 속성과 같아도 자기 값을 갖는다', () => {
  const columns = ['__proto__', 'constructor', 'toString']
  const empty = createUserSearchData(columns, undefined)
  assert.deepEqual(Object.entries(empty), columns.map((column) => [column, '']))

  // 화면 기록과 sessionStorage 에 담겼다 돌아온 값
  const restored = JSON.parse('{"__proto__":"가","constructor":"나","toString":"다"}')
  assert.deepEqual(Object.entries(createUserSearchData(columns, restored)), Object.entries(restored))
})
