// 조회 항목별 입력 예시(조회 항목 이름 → 신청자의 입력칸에 보여 줄 글)의 규칙. 만들기, 상세정보, 조회 화면이 함께 쓴다.
// 조회 항목 이름은 운영자가 정하므로 'toString', '__proto__' 같은 이름이 와도 되게 자기 속성만 읽고 쓴다.
// 브라우저 전역에 기대지 않아 node --test 로 검증한다.

// 백엔드 SearchPlaceholders 와 같은 값이다. 서버도 자바스크립트의 length 와 같은 단위로 센다.
export const MAX_SEARCH_PLACEHOLDER_LENGTH = 20

// 예시가 없을 때 넘기는 빈 값. 렌더마다 새 객체를 만들지 않는다.
export const NO_SEARCH_PLACEHOLDERS = Object.freeze({})

/** 항목의 예시. 없으면 ''. 백엔드가 배포되기 전의 응답처럼 values 가 없어도 된다. */
export const getSearchPlaceholder = (values, column) => {
  const text = values && Object.hasOwn(values, column) ? values[column] : ''
  return typeof text === 'string' ? text : ''
}

// 서버는 제어 문자(줄바꿈, 탭 포함)와 반쪽 이모지를 거절한다.
const toPlainText = (text) => text.replace(/\r\n|\p{Cc}/gu, ' ').replace(/\p{Cs}/gu, '')

// 이모지가 중간에서 잘리면 다른 그림이 되므로 보이는 글자 단위로 나눈다. Intl.Segmenter 가 없는 브라우저도 반쪽 이모지는 만들지 않는다.
const splitCharacters = (text) =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('ko').segment(text), ({ segment }) => segment)
    : Array.from(text)

const cutText = (text, maxLength) => {
  if (text.length <= maxLength) return text
  let result = ''
  for (const character of splitCharacters(text)) {
    if (result.length + character.length > maxLength) break
    result += character
  }
  return result
}

/**
 * 입력칸의 글을 저장할 수 있는 글로 다듬는다. 길이를 넘으면 커서 앞, 곧 방금 넣은 글의 끝부터 뺀다.
 * 한글 조합 중에 부르면 마지막 글자가 깨지므로 조합이 끝난 뒤에 부른다.
 * @param {string} text
 * @param {number} caret 커서 자리
 * @returns {{ value: string, caret: number }}
 */
export const fitSearchPlaceholder = (text, caret = text.length) => {
  const after = toPlainText(text.slice(caret))
  const before = cutText(
    toPlainText(text.slice(0, caret)),
    Math.max(0, MAX_SEARCH_PLACEHOLDER_LENGTH - after.length),
  )
  const value = cutText(before + after, MAX_SEARCH_PLACEHOLDER_LENGTH)
  return { value, caret: Math.min(before.length, value.length) }
}

const toSavedText = (text) => fitSearchPlaceholder(text).value.trim()

/** 요청에 넣을 예시. 고른 조회 항목만 담고 빈 예시는 뺀다. */
export const toSearchPlaceholders = (columns, values) =>
  Object.fromEntries(
    columns
      .map((column) => [column, toSavedText(getSearchPlaceholder(values, column))])
      .filter(([, text]) => text !== ''),
  )

/** 이 조회 항목들의 것을 뺀 예시. 저장된 것을 확인한 항목의 고친 예시를 비울 때 쓴다. */
export const omitSearchPlaceholders = (columns, values) =>
  Object.fromEntries(Object.entries(values).filter(([column]) => !columns.includes(column)))

/** 이 조회 항목들의 예시가 서로 같은지. 저장할 때처럼 다듬은 글로 견준다. */
export const isSameSearchPlaceholders = (columns, a, b) =>
  columns.every(
    (column) =>
      toSavedText(getSearchPlaceholder(a, column)) === toSavedText(getSearchPlaceholder(b, column)),
  )
