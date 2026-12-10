import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createInFlightLoader, parseSummaryResponse, quoteEventIdNumbers } from './summaryRequest.js'

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('eventId 숫자를 문자열로 읽어 64비트 값의 끝자리를 지킨다', () => {
  const title = '안내 "eventId":999999999999999999 와 \\"eventId\\": 1 은 제목 글자다'
  const body = JSON.stringify({
    success: true,
    data: { eventId: 0, eventTitle: title, eventType: 'FORM', searchColumns: ['이름'] },
  }).replace('"eventId":0', '"eventId":735412345678901234')

  const parsed = parseSummaryResponse(body)
  assert.equal(parsed.data.eventId, '735412345678901234')
  assert.equal(parsed.data.eventTitle, title)
  assert.deepEqual(parsed.data.searchColumns, ['이름'])
  assert.equal(parsed.success, true)
})

test('문자열 안이나 값으로 나온 "eventId" 는 건드리지 않는다', () => {
  const body = '{"note":"\\"eventId\\":123456789012345678","label":"eventId","eventId" : 735412345678901234 ,"n":735412345678901234}'
  assert.equal(
    quoteEventIdNumbers(body),
    '{"note":"\\"eventId\\":123456789012345678","label":"eventId","eventId" : "735412345678901234" ,"n":735412345678901234}',
  )
  const parsed = parseSummaryResponse(body)
  assert.equal(parsed.note, '"eventId":123456789012345678')
  assert.equal(parsed.label, 'eventId')
  assert.equal(parsed.eventId, '735412345678901234')
})

test('정수가 아니거나 이미 문자열인 eventId 는 그대로 둔다', () => {
  assert.equal(quoteEventIdNumbers('{"eventId":"preview-file-002"}'), '{"eventId":"preview-file-002"}')
  assert.equal(quoteEventIdNumbers('{"eventId":1.5}'), '{"eventId":1.5}')
  assert.equal(quoteEventIdNumbers('{"eventId":1e3}'), '{"eventId":1e3}')
  assert.equal(quoteEventIdNumbers('{"eventId":null}'), '{"eventId":null}')
  assert.equal(quoteEventIdNumbers('{"eventId":-12}'), '{"eventId":"-12"}')
  assert.equal(quoteEventIdNumbers('{"a":"\\\\","eventId":7}'), '{"a":"\\\\","eventId":"7"}')
})

test('이미 객체이거나 JSON 이 아닌 응답은 그대로 돌려준다', () => {
  const object = { success: true, data: { eventId: 'preview-file-002' } }
  assert.equal(parseSummaryResponse(object), object)
  assert.equal(parseSummaryResponse(''), '')
  assert.equal(parseSummaryResponse('<html>502 Bad Gateway</html>'), '<html>502 Bad Gateway</html>')
  assert.equal(parseSummaryResponse(undefined), undefined)
})

test('같은 이벤트를 기다리는 중에 다시 부르면 요청을 한 번만 보내고 결과를 나눠 받는다', async () => {
  const pending = deferred()
  const calls = []
  const load = createInFlightLoader((eventId) => {
    calls.push(eventId)
    return pending.promise
  })

  const first = load('123')
  const second = load('123')
  assert.equal(first, second)
  assert.deepEqual(calls, ['123'])

  pending.resolve({ eventId: '123' })
  assert.deepEqual(await first, { eventId: '123' })
  assert.equal(await second, await first)
})

test('다른 이벤트는 따로 요청한다', () => {
  const calls = []
  const load = createInFlightLoader((eventId) => {
    calls.push(eventId)
    return new Promise(() => {})
  })
  load('123')
  load('124')
  assert.deepEqual(calls, ['123', '124'])
})

test('끝난 요청은 지워져 다음 호출은 새로 요청한다', async () => {
  let count = 0
  const load = createInFlightLoader(async (eventId) => {
    count += 1
    return `${eventId}-${count}`
  })
  assert.equal(await load('123'), '123-1')
  assert.equal(await load('123'), '123-2')
  assert.equal(count, 2)
})

test('실패한 요청도 기다리던 호출이 함께 실패하고, 그 뒤 다시 시도하면 새로 요청한다', async () => {
  const attempts = [deferred(), deferred()]
  let count = 0
  const load = createInFlightLoader(() => attempts[count++].promise)

  const first = load('123')
  const second = load('123')
  attempts[0].reject(new Error('중간 오류'))
  await assert.rejects(first, /중간 오류/)
  await assert.rejects(second, /중간 오류/)
  assert.equal(count, 1)

  const retry = load('123')
  attempts[1].resolve('다시 받은 정보')
  assert.equal(await retry, '다시 받은 정보')
  assert.equal(count, 2)
})

test('요청 함수가 바로 예외를 던져도 거부된 Promise 로 돌려주고 기록을 남기지 않는다', async () => {
  let count = 0
  const load = createInFlightLoader(() => {
    count += 1
    throw new Error('주소 오류')
  })
  await assert.rejects(load('123'), /주소 오류/)
  await assert.rejects(load('123'), /주소 오류/)
  assert.equal(count, 2)
})
