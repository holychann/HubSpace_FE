// node --test 로 실행한다. 실제 axios 와 로컬 HTTP 서버로 제한 시간·중복 요청 기록·세션 유지 규칙을 검사한다.
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createApiClient } from './createApiClient.js'
import {
  DEFAULT_TIMEOUT_MS,
  isOfflineError,
  isResultUnknownError,
  isTimeoutError,
  NO_RESPONSE_MESSAGE,
  OFFLINE_FAILURE_LIMIT_MS,
  OFFLINE_MESSAGE,
  TIMEOUT_MESSAGE,
} from './requestTimeout.js'
import { AuthUnauthorizedError, AuthUnavailableError, createAuthRefresher } from '../utils/authRefresh.js'

// 응답하지 않는 요청을 빨리 끝낼 때만 쓴다. 응답을 받아야 하는 요청에 쓰면 컴퓨터가 바쁠 때 실패할 수 있다.
const SHORT_TIMEOUT_MS = 40
// 한 요청 안에서 401 은 받고 다시 보낸 요청은 시간이 초과되어야 할 때 쓴다.
const RETRY_TIMEOUT_MS = 1000

let tokenSeq = 0
const makeToken = () => {
  tokenSeq += 1
  const payload = { sub: 'user-1', exp: Math.floor(Date.now() / 1000) + 3600, n: tokenSeq }
  const encoded = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `header.${encoded}.signature`
}

// 요청마다 handlers 에서 하나씩 꺼내 응답한다. 'hang' 이면 응답하지 않고 둔다.
let server
let baseURL
let handlers = []
let received = []

before(async () => {
  server = createServer((req, res) => {
    received.push({ method: req.method, url: req.url, authorization: req.headers.authorization })
    const next = handlers.shift()
    if (next === 'hang') return
    if (next === 'drop') {
      req.socket.destroy()
      return
    }
    // html 은 Nginx 오류 화면처럼 JSON 이 아닌 본문이다.
    res.writeHead(next.status, { 'Content-Type': next.html ? 'text/html' : 'application/json' })
    res.end(next.html ?? JSON.stringify(next.body ?? {}))
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  baseURL = `http://127.0.0.1:${server.address().port}`
})

after(() => {
  server.closeAllConnections()
  server.close()
})

beforeEach(() => {
  handlers = []
  received = []
})

// 세션 갱신은 실제 createAuthRefresher 를 쓰고, 전송만 refreshResults 로 바꾼다.
const setup = ({ refreshResults = [], onClear, isOffline, now } = {}) => {
  const session = { accessToken: makeToken(), epoch: 'epoch-1', cleared: 0 }
  const refreshCalls = []
  const authFailures = []
  const maintenanceReports = []
  const authRefresher = createAuthRefresher({
    session: {
      getAccessToken: () => session.accessToken,
      getEpoch: () => session.epoch,
      saveAccessToken: (token) => {
        session.accessToken = token
      },
      startSession: () => assert.fail('새 세션을 시작하면 안 된다'),
      clear: () => {
        session.accessToken = null
        session.cleared += 1
        session.epoch = `epoch-cleared-${session.cleared}`
        onClear?.()
      },
    },
    transport: {
      refresh: async () => {
        refreshCalls.push(true)
        const next = refreshResults.shift()
        if (next === 'timeout') throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
        return next
      },
      exchange: () => assert.fail('교환 요청을 보내면 안 된다'),
    },
    sleep: () => Promise.resolve(),
  })
  const api = createApiClient({
    baseURL,
    authRefresher,
    getAuthSessionId: () => session.epoch,
    hasAccessToken: () => session.accessToken !== null,
    onAuthFailure: (error) => authFailures.push(error),
    onMaintenance: () => maintenanceReports.push(true),
    isOffline,
    now,
  })
  return { api, session, refreshCalls, authFailures, maintenanceReports }
}

const assertSessionKept = ({ session, refreshCalls, authFailures }, token) => {
  assert.equal(session.accessToken, token)
  assert.equal(session.epoch, 'epoch-1')
  assert.equal(session.cleared, 0)
  assert.equal(refreshCalls.length, 0)
  assert.equal(authFailures.length, 0)
}

test('제한 시간을 따로 주지 않은 요청에는 기본 제한 시간과 한국어 문구를 쓴다', () => {
  const { api } = setup()
  assert.equal(api.defaults.timeout, DEFAULT_TIMEOUT_MS)
  assert.equal(api.defaults.timeoutErrorMessage, TIMEOUT_MESSAGE)
})

test('시간이 초과되면 한국어 문구의 시간 초과 오류로 끝나고 세션은 그대로다', async () => {
  const context = setup()
  const token = context.session.accessToken
  handlers = ['hang']

  await assert.rejects(
    context.api.get('/v1/events', { requireAuth: true, timeout: SHORT_TIMEOUT_MS }),
    (error) => {
      assert.equal(isTimeoutError(error), true)
      assert.equal(error.code, 'ECONNABORTED')
      assert.equal(error.message, TIMEOUT_MESSAGE)
      return true
    },
  )
  assertSessionKept(context, token)
})

test('요청마다 제한 시간과 문구를 바꿀 수 있다', async () => {
  const { api } = setup()
  handlers = ['hang']

  await assert.rejects(
    api.post('/v1/events/form', {}, { timeout: SHORT_TIMEOUT_MS, timeoutErrorMessage: '확인해주세요.' }),
    { message: '확인해주세요.', code: 'ECONNABORTED' },
  )
})

test('기다리는 동안의 같은 요청은 막고, 시간이 초과된 뒤에는 바로 다시 보낼 수 있다', async () => {
  const { api } = setup()
  const request = (config) => api.get('/v1/events', { requireAuth: true, ...config })
  handlers = ['hang', { status: 200, body: { data: 'ok' } }]

  const first = request({ timeout: SHORT_TIMEOUT_MS })
  await assert.rejects(request(), { message: '중복 요청 차단됨' })
  await assert.rejects(first, isTimeoutError)
  assert.deepEqual(await request(), { data: 'ok' })
  assert.equal(received.length, 2)
})

// 다른 탭에서 다른 계정으로 로그인해 세션이 바뀐 상태
const switchSession = (session) => {
  session.accessToken = makeToken()
  session.epoch = 'epoch-2'
}

test('이전 세션의 요청이 응답을 기다리는 중이어도 새 세션의 같은 요청은 보낸다', async () => {
  const { api, session } = setup()
  const request = (config) => api.get('/user', { requireAuth: true, ...config })
  handlers = ['hang', { status: 200, body: { nickname: '새 계정' } }]

  const previous = request({ timeout: RETRY_TIMEOUT_MS })
  // 이전 세션의 요청이 먼저 서버에 닿은 뒤에 세션을 바꾼다.
  while (received.length < 1) await new Promise((resolve) => setTimeout(resolve, 5))
  switchSession(session)

  assert.deepEqual(await request(), { nickname: '새 계정' })
  assert.equal(received[1].authorization, `Bearer ${session.accessToken}`)
  await assert.rejects(previous, isTimeoutError)
})

test('이전 세션의 요청이 끝나도 새 세션에서 진행 중인 같은 요청의 기록은 지우지 않는다', async () => {
  const { api, session } = setup()
  const request = (config) => api.get('/user', { requireAuth: true, ...config })
  handlers = ['hang', 'hang']

  const previous = request({ timeout: SHORT_TIMEOUT_MS })
  while (received.length < 1) await new Promise((resolve) => setTimeout(resolve, 5))
  switchSession(session)
  const current = request({ timeout: RETRY_TIMEOUT_MS })
  current.catch(() => {})

  await assert.rejects(previous, isTimeoutError)
  await assert.rejects(request(), { message: '중복 요청 차단됨' })
  await assert.rejects(current, isTimeoutError)
})

// 대시보드는 세션이 비워질 때마다 목록을 다시 부른다. 다른 탭에서 로그아웃했으면 갱신이 401 로 끝나 세션 id 만 또 바뀌는데,
// 그때마다 새 세션의 요청으로 보면 로그인 화면으로 옮길 때까지 갱신을 수십 번 되풀이한다.
test('로그아웃한 상태에서 세션이 비워질 때마다 같은 요청을 다시 불러도 갱신은 한 번만 한다', async () => {
  const refetches = []
  const context = setup({
    refreshResults: Array.from({ length: 5 }, () => ({ status: 401 })),
    onClear: () => refetches.length < 5 && refetches.push(request().catch((error) => error)),
  })
  const request = () => context.api.get('/v1/events', { requireAuth: true })
  context.session.accessToken = null

  await assert.rejects(request(), AuthUnauthorizedError)
  const errors = await Promise.all(refetches)
  assert.deepEqual(errors.map((error) => error.message), ['중복 요청 차단됨'])
  assert.equal(context.refreshCalls.length, 1)
})

test('로그인이 필요 없는 요청은 세션이 바뀌어도 같은 요청으로 보고 막는다', async () => {
  const { api, session } = setup()
  handlers = ['hang']

  const first = api.get('/v1/events/1', { timeout: SHORT_TIMEOUT_MS })
  switchSession(session)
  await assert.rejects(api.get('/v1/events/1'), { message: '중복 요청 차단됨' })
  await assert.rejects(first, isTimeoutError)
})

test('본문이 있는 요청도 시간이 초과된 뒤 같은 내용으로 다시 보낼 수 있다', async () => {
  const { api } = setup()
  const request = (config) =>
    api.post('/v1/events/form', { eventTitle: 'MT 신청' }, { requireAuth: true, ...config })
  handlers = ['hang', { status: 200, body: { success: true } }]

  await assert.rejects(request({ timeout: SHORT_TIMEOUT_MS }), isTimeoutError)
  assert.deepEqual(await request(), { success: true })
})

for (const { name, handler } of [
  { name: '네트워크 오류', handler: 'drop' },
  { name: '500', handler: { status: 500 } },
  { name: '503', handler: { status: 503 } },
]) {
  test(`${name}에는 세션을 지우거나 갱신하지 않고, 시간 초과로 보지 않으며, 다시 보낼 수 있다`, async () => {
    const context = setup()
    const token = context.session.accessToken
    const request = () => context.api.get('/v1/events', { requireAuth: true })
    handlers = [handler, { status: 200, body: { data: 'ok' } }]

    await assert.rejects(request(), (error) => isTimeoutError(error) === false)
    assertSessionKept(context, token)
    assert.deepEqual(await request(), { data: 'ok' })
  })
}

test('401 이면 토큰을 갱신해 한 번 다시 보내고, 갱신 요청의 시간 초과로는 세션을 지우지 않는다', async () => {
  const renewed = makeToken()
  const context = setup({ refreshResults: ['timeout', { status: 200, accessToken: renewed }] })
  handlers = [{ status: 401 }, { status: 200, body: { data: 'ok' } }]

  assert.deepEqual(await context.api.get('/v1/events', { requireAuth: true }), { data: 'ok' })
  assert.equal(received[1].authorization, `Bearer ${renewed}`)
  assert.equal(context.session.cleared, 0)
  assert.equal(context.authFailures.length, 0)
})

test('401 뒤 갱신이 계속 시간 초과되면 세션을 유지하고 일시 오류로 끝난다', async () => {
  const context = setup({ refreshResults: ['timeout', 'timeout', 'timeout'] })
  const token = context.session.accessToken
  handlers = [{ status: 401 }]

  await assert.rejects(context.api.get('/v1/events', { requireAuth: true }), AuthUnavailableError)
  assert.equal(context.session.accessToken, token)
  assert.equal(context.session.cleared, 0)
  assert.equal(context.authFailures.some((error) => error instanceof AuthUnauthorizedError), false)
})

test('401 뒤 다시 보낸 요청이 시간 초과되어도 세션을 유지하고 다시 보낼 수 있다', async () => {
  const renewed = makeToken()
  const context = setup({ refreshResults: [{ status: 200, accessToken: renewed }] })
  const request = (config) => context.api.get('/v1/events', { requireAuth: true, ...config })
  handlers = [{ status: 401 }, 'hang', { status: 200, body: { data: 'ok' } }]

  await assert.rejects(request({ timeout: RETRY_TIMEOUT_MS }), isTimeoutError)
  assert.equal(context.session.accessToken, renewed)
  assert.equal(context.session.cleared, 0)
  assert.equal(context.authFailures.length, 0)
  assert.deepEqual(await request(), { data: 'ok' })
})

test('갱신까지 401 이면 그때만 세션을 지우고 로그인 만료를 알린다', async () => {
  const context = setup({ refreshResults: [{ status: 401 }] })
  handlers = [{ status: 401 }]

  await assert.rejects(context.api.get('/v1/events', { requireAuth: true }), AuthUnauthorizedError)
  assert.equal(context.session.cleared, 1)
  assert.equal(context.authFailures.length, 1)
  assert.equal(context.authFailures[0] instanceof AuthUnauthorizedError, true)
})

test('403 은 갱신하거나 세션을 지우지 않고, 서버 문구를 err.message 로 넘긴다', async () => {
  const context = setup()
  const token = context.session.accessToken
  const body = {
    success: false,
    error: { errorCode: 'USER-403', errorMessage: '이용이 정지된 계정입니다. 문의하기로 연락해 주세요.' },
  }
  handlers = [{ status: 403, body }]

  await assert.rejects(context.api.post('/v1/events/form', {}, { requireAuth: true }), (error) => {
    assert.equal(error.message, body.error.errorMessage)
    // 코드로 갈라 처리하는 화면이 읽는 원래 응답은 그대로다.
    assert.equal(error.response.status, 403)
    assert.deepEqual(error.response.data, body)
    return true
  })
  assertSessionKept(context, token)
  assert.equal(received.length, 1)
})

for (const { name, handler } of [
  { name: 'HTML 본문', handler: { status: 403, html: '<html>Forbidden</html>' } },
  {
    name: '문구가 객체인 본문',
    handler: { status: 403, body: { success: false, error: { errorMessage: { reason: '정지' } } } },
  },
  {
    name: '문구가 공백인 본문',
    handler: { status: 403, body: { success: false, error: { errorMessage: '  ' } } },
  },
  { name: 'error 가 문자열인 본문', handler: { status: 403, body: { success: false, error: 'FORBIDDEN' } } },
  {
    name: '감싸지 않은 본문',
    handler: { status: 403, body: { errorCode: 'COMMON-500', errorMessage: '서버 내부 오류입니다.' } },
  },
]) {
  test(`${name}이면 axios 의 기본 문구를 바꾸지 않는다`, async () => {
    const { api } = setup()
    handlers = [handler]

    await assert.rejects(api.get('/v1/events', { requireAuth: true }), {
      message: 'Request failed with status code 403',
    })
  })
}

test('로컬 미리보기에서는 로그인이 필요한 요청을 서버로 보내지 않는다', async () => {
  const api = createApiClient({ baseURL, isLocalPreview: true })

  await assert.rejects(api.delete('/v1/events/1', { requireAuth: true }), /로컬 미리보기 모드/)
  assert.equal(received.length, 0)
})

const MAINTENANCE_RESPONSE = {
  status: 503,
  body: { success: false, error: { errorCode: 'MAINTENANCE', errorMessage: '서비스 점검 중입니다. 잠시 후 다시 시도해주세요.' } },
}

test('로그인이 필요한 조회가 점검 응답을 받으면 점검을 알리고 세션은 그대로 둔다', async () => {
  const context = setup()
  const token = context.session.accessToken
  handlers = [MAINTENANCE_RESPONSE]

  await assert.rejects(context.api.get('/v1/events', { requireAuth: true }), { message: MAINTENANCE_RESPONSE.body.error.errorMessage })
  assert.equal(context.maintenanceReports.length, 1)
  assertSessionKept(context, token)
})

test('401 뒤 토큰 갱신이 점검으로 끝난 조회도 점검을 알린다', async () => {
  const context = setup({ refreshResults: [{ status: 503, maintenance: true }] })
  handlers = [{ status: 401 }]

  await assert.rejects(context.api.get('/v1/events', { requireAuth: true }), AuthUnavailableError)
  assert.equal(context.maintenanceReports.length, 1)
  assert.equal(context.session.cleared, 0)
})

test('저장·생성, 공개 조회, 점검이 아닌 503 에는 점검을 알리지 않는다', async () => {
  const { api, maintenanceReports } = setup()
  handlers = [MAINTENANCE_RESPONSE, MAINTENANCE_RESPONSE, { status: 503 }]

  await assert.rejects(api.post('/v1/events/form', {}, { requireAuth: true }), { message: MAINTENANCE_RESPONSE.body.error.errorMessage })
  await assert.rejects(api.get('/v1/events/1/summary'))
  await assert.rejects(api.get('/v1/events', { requireAuth: true }))
  assert.equal(maintenanceReports.length, 0)
})

// 생성 화면은 이 구분으로 '생성 여부를 확인하지 못했습니다'를 띄운다. 응답이 없다는 것만으로 가르면 보내지 않은 요청까지 섞인다.
for (const { name, handler, timeout } of [
  { name: '시간 초과', handler: 'hang', timeout: SHORT_TIMEOUT_MS },
  { name: '연결 끊김', handler: 'drop' },
  { name: '본문이 HTML 인 504', handler: { status: 504, html: '<html>504 Gateway Time-out</html>' } },
]) {
  test(`생성 요청의 결과를 모르는 상태로 본다: ${name}`, async () => {
    const { api } = setup()
    handlers = [handler]

    await assert.rejects(api.post('/v1/events/form', {}, { requireAuth: true, timeout }), isResultUnknownError)
  })
}

test('보내지 않았거나 서버가 거절한 생성 요청은 결과를 모르는 상태로 보지 않는다', async () => {
  const create = ({ api }, config) => api.post('/v1/events/form', {}, { requireAuth: true, ...config })
  const assertResultKnown = (promise, expected) =>
    assert.rejects(promise, (error) => {
      assert.match(error.message, expected)
      assert.equal(isResultUnknownError(error), false)
      return true
    })

  const pending = setup()
  handlers = ['hang']
  const first = create(pending, { timeout: SHORT_TIMEOUT_MS })
  await assertResultKnown(create(pending), /중복 요청 차단됨/)
  await assert.rejects(first, isTimeoutError)

  handlers = [{ status: 401 }]
  await assertResultKnown(create(setup({ refreshResults: [{ status: 401 }] })), /로그인이 만료되었습니다/)

  handlers = [{ status: 401 }]
  await assertResultKnown(
    create(setup({ refreshResults: ['timeout', 'timeout', 'timeout'] })),
    /로그인 상태를 확인하지 못했습니다/,
  )

  handlers = [MAINTENANCE_RESPONSE]
  await assertResultKnown(create(setup()), /서비스 점검 중입니다/)

  await assertResultKnown(create({ api: createApiClient({ baseURL, isLocalPreview: true }) }), /로컬 미리보기 모드/)
})

test('보낼 때 오프라인이어도 요청은 그대로 보내고, 응답 없이 곧바로 끝나면 닿지 않은 것으로 본다', async () => {
  const { api } = setup({ isOffline: () => true, now: () => 0 })
  const create = () => api.post('/v1/events/form', {}, { requireAuth: true })
  handlers = [{ status: 200, body: { success: true } }, 'drop']

  // 브라우저가 연결 상태를 잘못 알렸어도 쓸 수 있어야 한다.
  assert.deepEqual(await create(), { success: true })
  await assert.rejects(create(), (error) => isOfflineError(error) && !isResultUnknownError(error))
  assert.equal(received.length, 2)
})

test('보낼 때 오프라인이라고 했어도 곧바로 끝나지 않았으면 결과를 모르는 상태로 본다', async () => {
  // 보낸 때와 끝난 때
  const times = [0, OFFLINE_FAILURE_LIMIT_MS + 1]
  const { api } = setup({ isOffline: () => true, now: () => times.shift() })
  handlers = ['drop']

  await assert.rejects(
    api.post('/v1/events/form', {}, { requireAuth: true }),
    (error) => isResultUnknownError(error) && !isOfflineError(error),
  )
})

test('응답 없이 끝난 요청은 axios 의 영어 문구 대신 안내 문구를 err.message 로 넘긴다', async () => {
  const cases = [
    { isOffline: true, message: OFFLINE_MESSAGE },
    { isOffline: false, message: NO_RESPONSE_MESSAGE },
  ]
  for (const { isOffline, message } of cases) {
    const { api } = setup({ isOffline: () => isOffline, now: () => 0 })
    handlers = ['drop', 'drop']

    await assert.rejects(api.get('/v1/events/1', { requireAuth: true }), { message })
    await assert.rejects(api.post('/v1/events/1/close', {}, { requireAuth: true }), { message })
  }
})

test('연결 상태와 보낸 시각은 토큰 갱신을 기다린 뒤, 보내기 직전에 적는다', async () => {
  // 갱신을 기다리는 사이에 연결이 끊기고 10초가 지났다.
  const context = setup({
    refreshResults: [{ status: 200, accessToken: makeToken() }],
    isOffline: () => context.refreshCalls.length > 0,
    now: () => (context.refreshCalls.length > 0 ? 10 * 1000 : 0),
  })
  context.session.accessToken = null
  handlers = ['drop']

  await assert.rejects(context.api.post('/v1/events/form', {}, { requireAuth: true }), isOfflineError)
  assert.equal(context.refreshCalls.length, 1)
})

test('보낸 뒤에 오프라인이 된 요청은 서버에서 끝났을 수 있어 결과를 모르는 상태로 본다', async () => {
  // 보낼 때 한 번만 묻는다. 끊긴 뒤에 다시 물으면 오프라인이라고 답한다.
  const answers = [false]
  const { api } = setup({ isOffline: () => answers.shift() ?? true, now: () => 0 })
  handlers = ['drop']

  await assert.rejects(
    api.post('/v1/events/form', {}, { requireAuth: true }),
    (error) => isResultUnknownError(error) && !isOfflineError(error),
  )
})

test('401 뒤 다시 보내는 요청은 다시 보낼 때의 연결 상태와 시각으로 본다', async () => {
  const answers = [false, true]
  // 처음 보낸 때, 401 을 받은 때, 다시 보낸 때, 끝난 때
  const times = [0, 5000, 10000, 10010]
  const { api } = setup({
    refreshResults: [{ status: 200, accessToken: makeToken() }],
    isOffline: () => answers.shift(),
    now: () => times.shift(),
  })
  handlers = [{ status: 401 }, 'drop']

  // 처음 보낸 요청은 서버가 401 로 거절했고, 다시 보낸 요청은 닿지 않았다.
  await assert.rejects(api.post('/v1/events/form', {}, { requireAuth: true }), isOfflineError)
  assert.equal(received.length, 2)
})

test('요청 수 제한 429 는 결과를 아는 오류로 보고, 서버 문구를 넘기며, 갱신하거나 세션을 지우지 않는다', async () => {
  const context = setup()
  const token = context.session.accessToken
  const errorMessage = '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.'
  handlers = [{ status: 429, body: { success: false, error: { errorCode: 'RATE_LIMITED', errorMessage } } }]

  await assert.rejects(context.api.post('/v1/events/form', {}, { requireAuth: true }), (error) => {
    assert.equal(error.message, errorMessage)
    assert.equal(isResultUnknownError(error), false)
    return true
  })
  assertSessionKept(context, token)
})
