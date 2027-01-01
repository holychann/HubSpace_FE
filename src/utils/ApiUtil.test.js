// node --test 로 실행한다. module.registerHooks 를 쓰므로 Node 22.15 이상이 필요하다.
// 실제 ApiUtil 을 불러 axios 가 보내려는 본문을 검사한다. ApiClient 를 바꾸는 까닭은 sheetApi.test.js 와 같다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import axios from 'axios'

let bodies = []
globalThis.apiUtilTestClient = axios.create({
  headers: { 'Content-Type': 'application/json' },
  adapter: async (config) => {
    bodies.push(config.data)
    return { data: null, status: 200, headers: {}, config }
  },
})

registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier.endsWith('/apis/ApiClient.js')
      ? {
          url: 'data:text/javascript,export default globalThis.apiUtilTestClient',
          shortCircuit: true,
        }
      : nextResolve(specifier, context),
})

const { apiPatchPrivate, apiPostPrivate, apiPutPrivate } = await import('./ApiUtil.js')

const send = async (data, config) => {
  for (const request of [apiPostPrivate, apiPutPrivate, apiPatchPrivate]) {
    await request('/v1/events/1', data, config)
  }
  return bodies
}

beforeEach(() => {
  bodies = []
})

test('이름이 __proto__, constructor 인 키도 본문에서 빠지지 않는다', async () => {
  const text = '{"searchPlaceholders":{"__proto__":"가","constructor":"나","prototype":"다","학번":"24"}}'
  assert.deepEqual(await send(JSON.parse(text)), [text, text, text])
})

test('이미 글자인 본문은 다시 감싸지 않는다', async () => {
  const text = '{"eventTitle":"새 이름"}'
  assert.deepEqual(await send(text), [text, text, text])
})

test('파일이 든 본문과 비어 있는 본문은 그대로 넘긴다', async () => {
  const form = new FormData()
  form.append('file', new Blob(['이름,학번']), '명단.csv')
  // 파일을 올리는 요청은 모두 이 머리글을 준다. 없으면 axios 가 JSON 으로 바꾼다.
  const sent = await send(form, { headers: { 'Content-Type': 'multipart/form-data' } })
  assert.ok(sent.length === 3 && sent.every((body) => body === form))

  bodies = []
  assert.deepEqual(await send(undefined), [undefined, undefined, undefined])
})
