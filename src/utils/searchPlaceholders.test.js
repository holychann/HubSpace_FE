import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fitSearchPlaceholder,
  getSearchPlaceholder,
  isSameSearchPlaceholders,
  MAX_SEARCH_PLACEHOLDER_LENGTH,
  omitSearchPlaceholders,
  toSearchPlaceholders,
} from './searchPlaceholders.js'

const TWENTY = '가나다라마바사아자차카타파하거너더러머버'

test('항목의 예시를 읽고, 없으면 빈 글을 돌려준다', () => {
  assert.equal(getSearchPlaceholder({ 학번: '예) 2024123456' }, '학번'), '예) 2024123456')
  assert.equal(getSearchPlaceholder({ 학번: '예) 2024123456' }, '이름'), '')
  // 백엔드가 배포되기 전의 응답에는 필드가 없다.
  assert.equal(getSearchPlaceholder(undefined, '학번'), '')
  assert.equal(getSearchPlaceholder(null, '학번'), '')
  assert.equal(getSearchPlaceholder({ 학번: null }, '학번'), '')
})

test('객체에 원래 있는 이름이 조회 항목이어도 상속받은 값을 읽지 않는다', () => {
  for (const column of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    assert.equal(getSearchPlaceholder({}, column), '', column)
    const saved = JSON.parse(`{ "${column}": "예시" }`)
    assert.equal(getSearchPlaceholder(saved, column), '예시', column)
  }
})

test('요청에는 고른 조회 항목의 예시만 담고 빈 예시는 뺀다', () => {
  const values = { 학번: ' 예) 2024123456 ', 이름: '   ', 전화번호: '하이픈 없이', 납부일: '지난 선택' }
  assert.deepEqual(toSearchPlaceholders(['이름', '학번', '전화번호'], values), {
    학번: '예) 2024123456',
    전화번호: '하이픈 없이',
  })
  assert.deepEqual(toSearchPlaceholders(['이름', '학번'], {}), {})
  assert.deepEqual(toSearchPlaceholders(['이름', '학번'], undefined), {})
})

test('어떤 이름이든 요청의 자기 속성으로 담긴다', () => {
  const columns = ['__proto__', 'toString', 'constructor']
  const values = columns.reduce((prev, column) => ({ ...prev, [column]: `${column} 예시` }), {})
  assert.equal(
    JSON.stringify(toSearchPlaceholders(columns, values)),
    '{"__proto__":"__proto__ 예시","toString":"toString 예시","constructor":"constructor 예시"}',
  )
})

test('요청에 담기 전에 길이와 쓸 수 없는 문자를 다시 다듬는다', () => {
  // 한글을 조합하는 동안에는 화면이 20자를 넘는 글도 들고 있다.
  assert.deepEqual(toSearchPlaceholders(['이름'], { 이름: `${TWENTY}서` }), { 이름: TWENTY })
  assert.deepEqual(toSearchPlaceholders(['이름'], { 이름: '예)\t김\n리스트' }), { 이름: '예) 김 리스트' })
})

test('20자까지는 그대로 두고 넘는 글은 뒤에서 뺀다', () => {
  assert.equal(TWENTY.length, MAX_SEARCH_PLACEHOLDER_LENGTH)
  assert.deepEqual(fitSearchPlaceholder(TWENTY), { value: TWENTY, caret: 20 })
  assert.deepEqual(fitSearchPlaceholder(`${TWENTY}서`), { value: TWENTY, caret: 20 })
})

test('가운데에 넣은 글이 20자를 넘으면 뒤의 글을 지키고 넣은 글의 끝부터 뺀다', () => {
  // '가나' 뒤에 한 글자를 더 적었다.
  assert.deepEqual(fitSearchPlaceholder(`가나서${TWENTY.slice(2)}`, 3), { value: TWENTY, caret: 2 })
  // 17자에서 '가나' 뒤에 다섯 글자를 붙여 넣었다. 세 글자만 들어간다.
  const text = TWENTY.slice(0, 17)
  assert.deepEqual(fitSearchPlaceholder(`가나12345${text.slice(2)}`, 7), {
    value: `가나123${text.slice(2)}`,
    caret: 5,
  })
})

test('이모지가 잘리면 그 이모지를 통째로 뺀다', () => {
  const nineteen = TWENTY.slice(0, 19)
  assert.deepEqual(fitSearchPlaceholder(`${nineteen}😀`), { value: nineteen, caret: 19 })
  // 여러 글자로 이어진 이모지(가족 11자, 국기 4자)도 일부만 남기지 않는다.
  assert.equal(fitSearchPlaceholder(`${TWENTY.slice(0, 15)}👨‍👩‍👧‍👦`).value, TWENTY.slice(0, 15))
  assert.equal(fitSearchPlaceholder(`${TWENTY.slice(0, 18)}🇰🇷`).value, TWENTY.slice(0, 18))
  assert.equal(fitSearchPlaceholder(`${TWENTY.slice(0, 18)}😀`).value, `${TWENTY.slice(0, 18)}😀`)
})

test('Intl.Segmenter 가 없는 브라우저에서도 반쪽 이모지를 남기지 않는다', (t) => {
  const { Segmenter } = Intl
  t.after(() => {
    Intl.Segmenter = Segmenter
  })
  Intl.Segmenter = undefined
  const nineteen = TWENTY.slice(0, 19)
  assert.equal(fitSearchPlaceholder(`${nineteen}😀`).value, nineteen)
})

test('제어 문자는 띄어쓰기로 바꾸고 짝이 없는 반쪽 이모지는 지운다', () => {
  assert.deepEqual(fitSearchPlaceholder('예)\t2024\r\n1234\u0000'), { value: '예) 2024 1234 ', caret: 13 })
  assert.equal(fitSearchPlaceholder('가\u007f나\u009f다').value, '가 나 다')
  assert.equal(fitSearchPlaceholder('가\ud83d나\ude00').value, '가나')
})

test('앞뒤 공백과 빈 예시의 차이는 바뀐 것으로 보지 않는다', () => {
  const columns = ['이름', '학번']
  assert.equal(isSameSearchPlaceholders(columns, { 이름: '예) 김리스트 ' }, { 이름: '예) 김리스트' }), true)
  assert.equal(isSameSearchPlaceholders(columns, { 이름: '  ' }, {}), true)
  assert.equal(isSameSearchPlaceholders(columns, undefined, {}), true)
  assert.equal(isSameSearchPlaceholders(columns, { 학번: '예) 1' }, { 학번: '예) 2' }), false)
  assert.equal(isSameSearchPlaceholders(columns, { 학번: '예) 1' }, {}), false)
  // 조회 항목이 아닌 이름의 예시는 저장하지 않으므로 견주지 않는다.
  assert.equal(isSameSearchPlaceholders(columns, { 전화번호: '010' }, {}), true)
})

test('저장된 것을 확인한 항목의 고친 예시만 비우고 나머지는 남긴다', () => {
  const edits = JSON.parse('{ "이름": "예) 김리스트", "학번": "", "전화번호": "숫자만", "__proto__": "예시" }')
  assert.deepEqual(
    Object.entries(omitSearchPlaceholders(['이름', '학번', '소속'], edits)),
    [['전화번호', '숫자만'], ['__proto__', '예시']],
  )
  assert.deepEqual(Object.entries(omitSearchPlaceholders(['__proto__'], edits)).length, 3)
  assert.deepEqual(omitSearchPlaceholders(['이름'], {}), {})
})
