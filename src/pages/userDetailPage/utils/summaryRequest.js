// /summary 요청에 쓰는 순수 도구. React·API 코드를 가져오지 않아 node --test 로 검사한다.

const isJsonWhitespace = (char) => char === ' ' || char === '\t' || char === '\n' || char === '\r'

// "eventId" 키 뒤의 정수 토큰. 뒤에 소수점·지수가 붙으면 정수가 아니므로 건드리지 않는다.
const EVENT_ID_INTEGER = /-?\d+(?![\d.eE])/y

// JSON 문자열에서 키 "eventId" 의 정수 값을 따옴표로 감싼다.
// 서버는 eventId 를 64비트 숫자(TSID)로 보내 JSON.parse 하면 끝자리가 바뀌기 때문이다(예: 735412345678901234 → 735412345678901200).
// 문자열 리터럴은 통째로 건너뛰므로 제목 같은 값 안에 "eventId":123 이라는 글자가 있어도 바꾸지 않는다.
export const quoteEventIdNumbers = (text) => {
  let result = ''
  let copiedUntil = 0
  let index = 0

  while (index < text.length) {
    if (text[index] !== '"') {
      index += 1
      continue
    }

    // 문자열 리터럴의 끝(이스케이프되지 않은 따옴표)까지 건너뛴다
    const literalStart = index
    index += 1
    while (index < text.length && text[index] !== '"') {
      index += text[index] === '\\' ? 2 : 1
    }
    index += 1
    if (text.slice(literalStart, index) !== '"eventId"') continue

    // 뒤에 ':' 가 와야 키다. 값으로 쓰인 "eventId" 는 건너뛴다.
    let cursor = index
    while (cursor < text.length && isJsonWhitespace(text[cursor])) cursor += 1
    if (text[cursor] !== ':') continue
    cursor += 1
    while (cursor < text.length && isJsonWhitespace(text[cursor])) cursor += 1

    EVENT_ID_INTEGER.lastIndex = cursor
    const match = EVENT_ID_INTEGER.exec(text)
    if (!match) continue

    result += `${text.slice(copiedUntil, cursor)}"${match[0]}"`
    copiedUntil = cursor + match[0].length
    index = copiedUntil
  }

  return result + text.slice(copiedUntil)
}

// axios transformResponse 로 쓴다. eventId 를 문자열로 보존해 JSON 을 읽고,
// 이미 객체인 응답(로컬 미리보기 등)이나 JSON 이 아닌 응답은 axios 기본 동작처럼 그대로 돌려준다.
export const parseSummaryResponse = (data) => {
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(quoteEventIdNumbers(data))
  } catch {
    return data
  }
}

// 같은 key 의 요청이 진행 중이면 새로 부르지 않고 그 Promise 를 같이 돌려준다. 끝나면(성공·실패 모두) 기록을 지운다.
export const createInFlightLoader = (load) => {
  const inFlight = new Map()

  return (key) => {
    if (inFlight.has(key)) return inFlight.get(key)

    let promise
    try {
      promise = Promise.resolve(load(key))
    } catch (error) {
      return Promise.reject(error)
    }

    inFlight.set(key, promise)
    const forget = () => {
      if (inFlight.get(key) === promise) inFlight.delete(key)
    }
    promise.then(forget, forget)
    return promise
  }
}
