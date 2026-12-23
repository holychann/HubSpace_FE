import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPageSyncStore } from './pageSyncStore.js'
import { ServiceAdminError } from './serviceAdminRequest.js'

const SYNCED = { synced: true, newResponseCount: 3, errorCode: null, syncIssue: false }
const SYNCED_TOAST = { succeeded: true, message: '동기화했어요. 새 응답 3건을 가져왔어요.' }

// 요청마다 끝내는 함수를 calls 에, 띄운 토스트를 toasts 에 남긴다.
const setup = () => {
  const session = { id: 'session-a' }
  const calls = []
  const toasts = []
  const store = createPageSyncStore({
    getSessionId: () => session.id,
    syncPage: (id) => new Promise((resolve, reject) => calls.push({ id, resolve, reject })),
    showToast: (toast) => toasts.push(toast),
  })
  return { store, session, calls, toasts }
}

// 화면 하나가 구독한 것처럼 진행 상태와 끝난 결과를 모은다.
const mount = (store) => {
  const seen = { syncingIds: [store.getSyncingIds()], finished: [] }
  const unsubscribes = [
    store.subscribe(() => seen.syncingIds.push(store.getSyncingIds())),
    store.subscribeFinish((event) => seen.finished.push(event)),
  ]
  return { seen, unmount: () => unsubscribes.forEach((unsubscribe) => unsubscribe()) }
}

test('시작하면 진행 중으로 보이고, 끝나면 풀린 뒤 결과를 알린다', async () => {
  const { store, calls, toasts } = setup()
  const { seen } = mount(store)

  const syncing = store.sync('1')
  calls[0].resolve(SYNCED)
  await syncing

  assert.deepEqual(seen.syncingIds, [[], ['1'], []])
  assert.deepEqual(toasts, [SYNCED_TOAST])
  assert.deepEqual(seen.finished, [{ id: '1', next: 'reload' }])
})

test('화면을 나갔다 돌아와도 진행 중이고, 끝나면 돌아온 화면에만 알린다', async () => {
  const { store, calls, toasts } = setup()
  const left = mount(store)
  const syncing = store.sync('1')
  left.unmount()

  const returned = mount(store)
  assert.deepEqual(returned.seen.syncingIds, [['1']])
  calls[0].resolve(SYNCED)
  await syncing

  assert.deepEqual(store.getSyncingIds(), [])
  assert.deepEqual(returned.seen.finished, [{ id: '1', next: 'reload' }])
  assert.deepEqual(left.seen.finished, [])
  assert.deepEqual(toasts, [SYNCED_TOAST])
})

test('관리 화면 밖에 있을 때 끝나도 토스트로 알린다', async () => {
  const { store, calls, toasts } = setup()
  const syncing = store.sync('1')
  calls[0].resolve(SYNCED)
  await syncing
  assert.deepEqual(toasts, [SYNCED_TOAST])
})

test('같은 페이지가 진행 중이면 다시 시작하지 않고, 끝나면 다시 시작할 수 있다', async () => {
  const { store, calls } = setup()
  const first = store.sync('1')
  await store.sync('1')
  assert.deepEqual(calls.map(({ id }) => id), ['1'])
  assert.deepEqual(store.getSyncingIds(), ['1'])

  calls[0].resolve(SYNCED)
  await first
  store.sync('1')
  assert.deepEqual(calls.map(({ id }) => id), ['1', '1'])
})

test('다른 페이지는 함께 동기화하고 끝난 것만 푼다', async () => {
  const { store, calls } = setup()
  const first = store.sync('1')
  store.sync('2')
  assert.deepEqual(store.getSyncingIds(), ['1', '2'])

  calls[0].resolve(SYNCED)
  await first
  assert.deepEqual(store.getSyncingIds(), ['2'])
})

test('기다리는 동안 세션이 바뀌면 성공이든 실패든 알리지 않고 정리한다', async () => {
  for (const [settle, value] of [
    ['resolve', SYNCED],
    ['reject', new ServiceAdminError('확인하지 못했어요.', { kind: 'unknown' })],
  ]) {
    const { store, session, calls, toasts } = setup()
    const previous = store.sync('1')

    session.id = 'session-b'
    const { seen } = mount(store)
    assert.deepEqual(seen.syncingIds, [[]])
    calls[0][settle](value)
    await previous

    assert.deepEqual(toasts, [])
    assert.deepEqual(seen.finished, [])
    session.id = 'session-a'
    assert.deepEqual(store.getSyncingIds(), [])
  }
})

test('이전 세션이 같은 페이지를 동기화하고 있어도 새 세션은 시작할 수 있고, 서로의 진행 상태를 풀지 않는다', async () => {
  const { store, session, calls } = setup()
  const previous = store.sync('1')
  session.id = 'session-b'
  store.sync('1')
  assert.equal(calls.length, 2)

  calls[0].resolve(SYNCED)
  await previous
  assert.deepEqual(store.getSyncingIds(), ['1'])
})

test('실패도 진행 상태를 풀고, 화면을 새로 읽을 필요가 없으면 토스트만 띄운다', async () => {
  const { store, calls, toasts } = setup()
  const { seen } = mount(store)

  const rejected = store.sync('1')
  calls[0].reject(new ServiceAdminError('잘못된 요청입니다.', { kind: 'server', code: 'COMMON-400', status: 400 }))
  await rejected
  assert.deepEqual(toasts, [
    { succeeded: false, message: '지금 동기화를 하지 못했어요. 잠시 후 다시 시도해 주세요.' },
  ])

  const gone = store.sync('1')
  calls[1].reject(new ServiceAdminError('이벤트를 찾을 수 없습니다.', { kind: 'server', code: 'EVENT-404', status: 200 }))
  await gone
  assert.deepEqual(seen.finished, [{ id: '1', next: 'list' }])
  assert.deepEqual(store.getSyncingIds(), [])
})

test('바뀌지 않았으면 같은 배열을 돌려준다', () => {
  const { store } = setup()
  assert.equal(store.getSyncingIds(), store.getSyncingIds())
  store.sync('1')
  assert.equal(store.getSyncingIds(), store.getSyncingIds())
})
