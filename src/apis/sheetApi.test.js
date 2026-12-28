// node --test 로 실행한다. module.registerHooks 를 쓰므로 Node 22.15 이상이 필요하다.
// 실제 sheetApi 와 ApiUtil 을 불러, axios 가 보내려는 요청이 백엔드의 API 계약과 같은지 검사한다.
// ApiClient 는 브라우저 전역과 환경 변수를 읽어 Node 에서 불러올 수 없으므로, 보내지 않고 기록만 하는 axios 로 바꾼다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import axios from 'axios'

let requests = []
// 서버의 답. 함수면 부른 결과를 답으로 쓴다(오류를 던질 때).
let reply

const client = axios.create({
  adapter: async (config) => {
    requests.push(config)
    return { data: typeof reply === 'function' ? reply() : reply, status: 200, headers: {}, config }
  },
})
client.interceptors.response.use((res) => res.data)
globalThis.sheetApiTestClient = client

registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier.endsWith('/apis/ApiClient.js')
      ? {
          url: 'data:text/javascript,export default globalThis.sheetApiTestClient',
          shortCircuit: true,
        }
      : nextResolve(specifier, context),
})

const {
  createSheetEvent,
  fetchSheetPickerToken,
  fetchSheetRows,
  fetchSheetTabs,
  isSheetResponseUnreadable,
  relinkSheet,
  syncSheet,
} = await import('./sheetApi.js')
const { toSyncOutcome } = await import('../utils/sheetSync.js')

const SPREADSHEET_ID = '1AbC_dEf-123'
const SELECTION = {
  spreadsheetId: SPREADSHEET_ID,
  sheetId: 0,
  searchColumns: ['이름', '학번'],
  displayColumns: ['납부 여부'],
}

const CALLS = [
  {
    name: 'fetchSheetPickerToken',
    call: () => fetchSheetPickerToken(),
    method: 'post',
    url: '/v1/sheets/picker-token',
    body: undefined,
    timeout: 30 * 1000,
  },
  {
    name: 'fetchSheetTabs',
    call: () => fetchSheetTabs(SPREADSHEET_ID),
    method: 'post',
    url: '/v1/sheets/tabs',
    body: { spreadsheetId: SPREADSHEET_ID },
    timeout: 30 * 1000,
  },
  {
    name: 'fetchSheetRows',
    call: () => fetchSheetRows(SPREADSHEET_ID, 0),
    method: 'post',
    url: '/v1/sheets/rows',
    body: { spreadsheetId: SPREADSHEET_ID, sheetId: 0 },
    timeout: 30 * 1000,
  },
  {
    name: 'createSheetEvent',
    call: () => createSheetEvent({ eventTitle: '학생회비 납부 여부 조회', ...SELECTION }),
    method: 'post',
    url: '/v1/events/sheet',
    body: { eventTitle: '학생회비 납부 여부 조회', ...SELECTION },
    timeout: 65 * 1000,
  },
  {
    name: 'syncSheet',
    call: () => syncSheet('812'),
    method: 'post',
    url: '/v1/events/812/sheet/sync',
    body: undefined,
    timeout: 65 * 1000,
  },
  {
    name: 'relinkSheet',
    call: () => relinkSheet('812', SELECTION),
    method: 'put',
    url: '/v1/events/812/sheet',
    body: SELECTION,
    timeout: 65 * 1000,
  },
]

beforeEach(() => {
  requests = []
  reply = { success: true, data: {} }
})

for (const { name, call, method, url, body, timeout } of CALLS) {
  test(`${name} 은 계약의 메서드, 경로, 본문, 제한 시간으로 로그인이 필요한 요청을 하나 보낸다`, async () => {
    await call()

    assert.equal(requests.length, 1)
    const [request] = requests
    assert.equal(request.method, method)
    assert.equal(request.url, url)
    assert.deepEqual(request.data === undefined ? undefined : JSON.parse(request.data), body)
    assert.equal(request.timeout, timeout)
    assert.equal(request.requireAuth, true)
  })
}

test('스프레드시트 ID 는 주소에 넣지 않는다', async () => {
  for (const { call } of CALLS) await call()

  assert.equal(requests.length, CALLS.length)
  for (const request of requests) {
    assert.ok(!client.getUri(request).includes(SPREADSHEET_ID), request.url)
  }
})

test('서버가 모르는 항목은 거절하므로 계약에 없는 값은 본문에 담지 않는다', async () => {
  const extra = { spreadsheetName: '2026-2 학생회비 납부 명단', dataset: { rows: [] } }
  await createSheetEvent({ eventTitle: '학생회비 납부 여부 조회', ...SELECTION, ...extra })
  await relinkSheet('812', { ...SELECTION, ...extra, eventTitle: '학생회비 납부 여부 조회' })

  const [created, relinked] = requests.map(({ data }) => JSON.parse(data))
  assert.deepEqual(created, { eventTitle: '학생회비 납부 여부 조회', ...SELECTION })
  assert.deepEqual(relinked, SELECTION)
})

test('이벤트 ID 는 자릿수가 많아도 문자열 그대로 주소에 넣는다', async () => {
  await syncSheet('812345678901234567')
  await relinkSheet('812345678901234567', SELECTION)

  assert.deepEqual(
    requests.map(({ url }) => url),
    ['/v1/events/812345678901234567/sheet/sync', '/v1/events/812345678901234567/sheet'],
  )
})

test('조회, 반영, 다시 고르기는 응답의 data 를 돌려준다', async () => {
  const data = { rowCount: 250 }
  reply = { success: true, data }

  for (const { name, call } of CALLS.filter(({ name }) => name !== 'createSheetEvent')) {
    assert.deepEqual(await call(), data, name)
  }
})

test('만들기는 엑셀 만들기처럼 응답 본문을 그대로 돌려준다', async () => {
  reply = { success: true, data: { eventId: 1 } }
  assert.deepEqual(await createSheetEvent({ eventTitle: '이름', ...SELECTION }), reply)
})

test('서버가 돌려준 오류는 상태 코드와 본문이 든 그대로 넘긴다', async () => {
  const error = Object.assign(new Error('Request failed with status code 409'), {
    response: { status: 409, data: { success: false, error: { errorCode: 'EVENT-409' } } },
  })
  reply = () => {
    throw error
  }

  for (const { name, call } of CALLS) {
    await assert.rejects(call(), (thrown) => thrown === error, name)
  }
})

test('성공이라는 표시가 없는 본문은 성공으로 보지 않는다', async () => {
  reply = '<html></html>'
  await assert.rejects(syncSheet('812'), Error)

  reply = {
    success: false,
    error: { errorCode: 'SHEET-404', errorMessage: '시트를 열 수 없습니다.' },
  }
  await assert.rejects(fetchSheetTabs(SPREADSHEET_ID), { message: '시트를 열 수 없습니다.' })
})

test('success 가 없는 2xx 답은 읽지 못한 답으로 알아본다', async () => {
  // 만들기는 본문을 그대로 돌려주므로 화면이 본문의 success 로 가른다.
  const calls = CALLS.filter(({ name }) => name !== 'createSheetEvent')
  for (const body of ['<html></html>', '', { data: { rowCount: 250 } }, { success: false }]) {
    reply = body
    for (const { name, call } of calls) {
      await assert.rejects(call(), isSheetResponseUnreadable, `${name} ${JSON.stringify(body)}`)
    }
  }
})

// sheetSync.js 는 이 파일을 불러올 수 없어 오류의 표시를 직접 본다. 둘이 어긋나면 저장됐을 수 있는 반영을 실패로 알린다.
test('반영의 답을 읽지 못하면 결과를 모르는 것으로 다룬다', async () => {
  reply = '<html></html>'
  const thrown = await syncSheet('812').catch((reason) => reason)
  assert.deepEqual(toSyncOutcome(thrown), { status: 'unknown' })
})

test('서버가 준 오류와 응답 없음은 읽지 못한 답이 아니다', async () => {
  const errors = [
    Object.assign(new Error('서버 내부 오류입니다.'), {
      isAxiosError: true,
      response: { status: 500, data: { success: false, error: { errorCode: 'COMMON-500' } } },
    }),
    Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' }),
    // createApiClient 가 보내지 않고 던지는 오류. 결과를 안다.
    new Error('중복 요청 차단됨'),
  ]
  for (const error of errors) {
    reply = () => {
      throw error
    }
    const thrown = await syncSheet('812').catch((reason) => reason)
    assert.equal(thrown, error)
    assert.equal(isSheetResponseUnreadable(thrown), false, error.message)
  }
  assert.equal(isSheetResponseUnreadable(undefined), false)
})
