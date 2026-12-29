// node --test 로 실행한다. 구글 스크립트를 부르지 않고, 붙인 script 와 선택 창에 준 설정을 기록하는 가짜 브라우저로 검사한다.
// 실제 선택 창은 운영 주소와 운영 토큰이 있어야 열리므로 여기서 확인하지 못한다.
import { afterEach, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers'
import { DEFAULT_TIMEOUT_MS } from '../apis/requestTimeout.js'

const ACCESS = { accessToken: 'token', appId: '123456789012', apiKey: 'key' }
const SHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet'

let scripts
let pickers
let dispose
let pickSpreadsheet
let moduleCount = 0

beforeEach(async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  scripts = []
  pickers = []
  dispose = () => {}
  globalThis.window = {}
  globalThis.document = {
    createElement: (tagName) => ({
      tagName,
      isAttached: false,
      remove() {
        this.isAttached = false
      },
    }),
    head: {
      append: (script) => {
        script.isAttached = true
        scripts.push(script)
      },
    },
  }
  // 불러온 스크립트를 기억하는 모듈이라 테스트마다 새로 부른다.
  moduleCount += 1
  ;({ pickSpreadsheet } = await import(`./googlePicker.js?${moduleCount}`))
})

afterEach(() => {
  mock.timers.reset()
  delete globalThis.window
  delete globalThis.document
})

// google.picker 흉내. 만든 창마다 보기와 설정, 콜백을 pickers 에 남긴다.
const createPickerApi = () => {
  class DocsView {
    constructor(viewId) {
      this.settings = { viewId }
    }
    setMode(mode) {
      this.settings.mode = mode
      return this
    }
    setMimeTypes(mimeTypes) {
      this.settings.mimeTypes = mimeTypes
      return this
    }
    setOwnedByMe(ownedByMe) {
      this.settings.ownedByMe = ownedByMe
      return this
    }
    setLabel(label) {
      this.settings.label = label
      return this
    }
  }
  class PickerBuilder {
    constructor() {
      this.opened = { views: [], isVisible: false }
    }
    addView(view) {
      this.opened.views.push(view.settings)
      return this
    }
    build() {
      // 실제 창처럼 만들 때의 설정으로 굳는다. 그 뒤에 builder 나 보기를 바꿔도 창은 바뀌지 않는다.
      const opened = { ...this.opened, views: this.opened.views.map((view) => ({ ...view })) }
      pickers.push(opened)
      return {
        setVisible: (isVisible) => (opened.isVisible = isVisible),
        dispose: dispose && (() => dispose(opened)),
      }
    }
  }
  for (const [method, key] of [
    ['setOAuthToken', 'accessToken'],
    ['setAppId', 'appId'],
    ['setDeveloperKey', 'apiKey'],
    ['setLocale', 'locale'],
    ['setTitle', 'title'],
    ['setCallback', 'callback'],
  ]) {
    PickerBuilder.prototype[method] = function (value) {
      this.opened[key] = value
      return this
    }
  }
  PickerBuilder.prototype.setSize = function (width, height) {
    this.opened.size = { width, height }
    return this
  }
  return {
    DocsView,
    PickerBuilder,
    ViewId: { SPREADSHEETS: 'spreadsheets' },
    DocsViewMode: { LIST: 'list' },
    Action: { PICKED: 'picked', CANCEL: 'cancel', ERROR: 'error' },
    Response: { ACTION: 'action', DOCUMENTS: 'docs' },
    Document: { ID: 'id', NAME: 'name' },
  }
}

// 이미 끝난 Promise 의 뒤처리가 돌게 한다.
const flush = () => new Promise((resolve) => setImmediate(resolve))

// 마지막에 붙인 script 가 도착한다. loadModule 은 gapi.load 가 할 일이다.
const arrive = async (loadModule) => {
  window.gapi = {
    load: (name, config) => {
      assert.equal(name, 'picker')
      loadModule(config)
    },
  }
  scripts.at(-1).onload()
  await flush()
}
const succeed = ({ callback }) => {
  window.google = { picker: createPickerApi() }
  callback()
}
const open = async (access = ACCESS) => {
  const result = pickSpreadsheet(access)
  await arrive(succeed)
  return { result, picker: pickers.at(-1) }
}

test('시트만 보이는 목록 보기 두 개와 받은 토큰으로 선택 창을 연다', async () => {
  const { result, picker } = await open()

  assert.equal(scripts[0].tagName, 'script')
  assert.equal(scripts[0].src, 'https://apis.google.com/js/api.js')
  const { callback, ...settings } = picker
  assert.deepEqual(settings, {
    views: [
      {
        viewId: 'spreadsheets',
        mode: 'list',
        mimeTypes: SHEET_MIME_TYPE,
        label: '모든 시트',
      },
      {
        viewId: 'spreadsheets',
        mode: 'list',
        mimeTypes: SHEET_MIME_TYPE,
        ownedByMe: false,
        label: '공유받은 시트',
      },
    ],
    locale: 'ko',
    title: '시트 고르기',
    size: { width: 720, height: 560 },
    accessToken: 'token',
    appId: '123456789012',
    apiKey: 'key',
    isVisible: true,
  })

  callback({ action: 'cancel' })
  await result
})

test('보기에_이름을_줄_수_없어도_창은_열린다', async () => {
  const result = pickSpreadsheet(ACCESS)
  await arrive(({ callback }) => {
    window.google = { picker: createPickerApi() }
    // 구글이 지원 중단으로 표시한 메서드라 언젠가 없어질 수 있다.
    delete window.google.picker.DocsView.prototype.setLabel
    callback()
  })
  assert.equal(pickers.length, 1)
  assert.equal(pickers[0].isVisible, true)
  assert.equal(pickers[0].locale, 'ko')
  // 이름만 없고 두 보기의 나머지 설정은 그대로다.
  const view = { viewId: 'spreadsheets', mode: 'list', mimeTypes: SHEET_MIME_TYPE }
  assert.deepEqual(pickers[0].views, [view, { ...view, ownedByMe: false }])

  pickers[0].callback({ action: 'picked', docs: [{ id: 'sheet-1', name: '명단' }] })
  assert.deepEqual(await result, { id: 'sheet-1', name: '명단' })
})

test('API 키가 없으면 키 없이 연다', async () => {
  for (const apiKey of [null, undefined, '']) {
    const { result, picker } = await open({ ...ACCESS, apiKey })
    assert.equal('apiKey' in picker, false, String(apiKey))
    picker.callback({ action: 'cancel' })
    await result
  }
})

test('고르면 시트의 ID 와 이름만 돌려주고, 닫으면 null 을 돌려준다', async () => {
  const picked = await open()
  // 창이 뜬 것을 알리는 답은 결과가 아니다.
  picked.picker.callback({ action: 'loaded' })
  picked.picker.callback({
    action: 'picked',
    docs: [{ id: 'sheet-1', name: '1차 납부 명단', url: 'https://example.com', mimeType: 'x' }],
  })
  assert.deepEqual(await picked.result, { id: 'sheet-1', name: '1차 납부 명단' })

  const canceled = pickSpreadsheet(ACCESS)
  await flush()
  pickers.at(-1).callback({ action: 'cancel' })
  assert.equal(await canceled, null)
})

test('선택 창이 오류를 알리거나 열리지 않으면 거부한다', async () => {
  const { result, picker } = await open()
  picker.callback({ action: 'error' })
  await assert.rejects(result, Error)

  window.google.picker.PickerBuilder.prototype.build = () => {
    throw new Error('build')
  }
  await assert.rejects(pickSpreadsheet(ACCESS), /build/)
})

test('구글 스크립트는 여러 번 열어도 한 번만 부른다', async () => {
  const results = [pickSpreadsheet(ACCESS), pickSpreadsheet(ACCESS)]
  await arrive(succeed)
  results.push(pickSpreadsheet(ACCESS))
  await flush()

  assert.equal(scripts.length, 1)
  assert.equal(pickers.length, 3)
  for (const { callback } of pickers) callback({ action: 'cancel' })
  assert.deepEqual(await Promise.all(results), [null, null, null])
})

test('스크립트나 선택 창 코드를 불러오지 못하면 거부하고, 다시 부르면 처음부터 다시 불러온다', async () => {
  const failures = {
    '네트워크 오류나 차단': () => scripts.at(-1).onerror(),
    '스크립트가 빈 내용으로 바뀜': () => {
      delete window.gapi
      scripts.at(-1).onload()
    },
    'gapi.load 의 오류': () => arrive(({ onerror }) => onerror()),
    // 구글의 api.js 는 선택 창 코드를 받지 못해도 알리지 않는다.
    'gapi.load 의 답이 없음': async () => {
      await arrive(() => {})
      mock.timers.tick(DEFAULT_TIMEOUT_MS)
    },
    '스크립트의 답이 없음': () => mock.timers.tick(DEFAULT_TIMEOUT_MS),
  }
  for (const [name, fail] of Object.entries(failures)) {
    const before = scripts.length
    window.___jsl = { isFromLastTry: true }
    const rejected = assert.rejects(pickSpreadsheet(ACCESS), Error, name)
    assert.equal(scripts.length, before + 1, name)
    await fail()
    await rejected
    assert.equal(scripts.at(-1).isAttached, false, name)
    // 남아 있으면 api.js 가 선택 창 코드를 다시 받지 않는다.
    assert.equal(window.gapi, undefined, name)
    assert.equal(window.___jsl, undefined, name)
  }

  const { result, picker } = await open()
  assert.equal(scripts.length, Object.keys(failures).length + 1)
  picker.callback({ action: 'cancel' })
  assert.equal(await result, null)
})

test('창을 연 뒤에는 오래 골라도 거부하지 않는다', async () => {
  const { result, picker } = await open()
  mock.timers.tick(DEFAULT_TIMEOUT_MS * 10)
  picker.callback({ action: 'picked', docs: [{ id: 'sheet-1', name: '명단' }] })
  assert.deepEqual(await result, { id: 'sheet-1', name: '명단' })
})

// 취소한 뒤에 남은 리스너를 셀 수 있는 신호
const createAbort = () => {
  const controller = new AbortController()
  const { signal } = controller
  const listeners = new Set()
  const { addEventListener, removeEventListener } = signal
  signal.addEventListener = (type, listener, ...rest) => {
    listeners.add(listener)
    addEventListener.call(signal, type, listener, ...rest)
  }
  signal.removeEventListener = (type, listener, ...rest) => {
    listeners.delete(listener)
    removeEventListener.call(signal, type, listener, ...rest)
  }
  return { signal, listeners, cancel: () => controller.abort() }
}

test('취소하면_창을_열지_않는다', async () => {
  // 부르기 전에 취소했으면 스크립트도 부르지 않는다.
  const early = createAbort()
  early.cancel()
  assert.equal(await pickSpreadsheet(ACCESS, early.signal), null)
  assert.equal(scripts.length, 0)

  // 스크립트를 받는 사이에 취소하면 다 받기를 기다리지 않고 끝난다.
  const waiting = createAbort()
  const canceled = pickSpreadsheet(ACCESS, waiting.signal)
  waiting.cancel()
  assert.equal(await canceled, null)
  assert.equal(waiting.listeners.size, 0)

  await arrive(succeed)
  assert.equal(pickers.length, 0)
})

test('열린_뒤에_취소하면_창을_닫고_null', async () => {
  const { signal, listeners, cancel } = createAbort()
  const result = pickSpreadsheet(ACCESS, signal)
  await arrive(succeed)
  assert.equal(pickers[0].isVisible, true)

  cancel()
  assert.equal(await result, null)
  assert.equal(pickers[0].isVisible, false)
  assert.equal(listeners.size, 0)
})

test('취소하지_않고_끝나면_리스너를_남기지_않고_창에_손대지_않는다', async () => {
  const { signal, listeners, cancel } = createAbort()
  const result = pickSpreadsheet(ACCESS, signal)
  await arrive(succeed)
  pickers[0].callback({ action: 'picked', docs: [{ id: 'sheet-1', name: '명단' }] })
  assert.deepEqual(await result, { id: 'sheet-1', name: '명단' })
  assert.equal(listeners.size, 0)

  pickers[0].isVisible = '구글이 정한 값'
  cancel()
  assert.equal(pickers[0].isVisible, '구글이 정한 값')
})

// 창이 끝나는 네 가지 길. settled 는 pickSpreadsheet 의 결과다.
const CLOSINGS = {
  골랐을_때: {
    close: ({ picker }) =>
      picker.callback({ action: 'picked', docs: [{ id: 'sheet-1', name: '명단' }] }),
    settled: { status: 'fulfilled', value: { id: 'sheet-1', name: '명단' } },
  },
  닫았을_때: {
    close: ({ picker }) => picker.callback({ action: 'cancel' }),
    settled: { status: 'fulfilled', value: null },
  },
  오류: {
    close: ({ picker }) => picker.callback({ action: 'error' }),
    settled: { status: 'rejected', reason: new Error('구글 파일 선택 창에서 오류가 났습니다.') },
  },
  취소: {
    close: ({ cancel }) => cancel(),
    settled: { status: 'fulfilled', value: null },
  },
}
const openWithSignal = async () => {
  const { signal, cancel } = createAbort()
  const result = pickSpreadsheet(ACCESS, signal)
  await arrive(succeed)
  return { result, picker: pickers.at(-1), cancel }
}

test('다_쓴_창은_답을_받은_뒤에_한_번만_치운다', async () => {
  for (const [name, { close, settled }] of Object.entries(CLOSINGS)) {
    const disposed = []
    dispose = (picker) => disposed.push(picker)
    const opened = await openWithSignal()
    assert.equal(disposed.length, 0, name)

    close(opened)
    // 구글이 답을 알리는 콜백 안에서는 치우지 않는다.
    assert.equal(disposed.length, 0, name)
    assert.deepEqual(await Promise.allSettled([opened.result]), [settled], name)
    assert.deepEqual(disposed, [opened.picker], name)

    // 뒤늦은 취소와 답에는 다시 치우지 않는다.
    opened.cancel()
    opened.picker.callback({ action: 'cancel' })
    await flush()
    assert.equal(disposed.length, 1, name)
  }
})

test('창을_치우지_못해도_결과는_같다', async () => {
  const failures = {
    'dispose 가 없음': null,
    'dispose 가 던짐': () => {
      throw new Error('dispose')
    },
  }
  for (const [failure, nextDispose] of Object.entries(failures)) {
    dispose = nextDispose
    for (const [name, { close, settled }] of Object.entries(CLOSINGS)) {
      const opened = await openWithSignal()
      close(opened)
      assert.deepEqual(await Promise.allSettled([opened.result]), [settled], `${name}, ${failure}`)
    }
  }
})

test('취소한_뒤_다시_열면_받던_스크립트를_이어_쓰고_시간은_다시_잰다', async () => {
  const { signal, cancel } = createAbort()
  const canceled = pickSpreadsheet(ACCESS, signal)
  mock.timers.tick(DEFAULT_TIMEOUT_MS - 1)
  cancel()
  assert.equal(await canceled, null)

  // 취소한 것의 시간이 남아 있으면 여기서 이어 쓰는 스크립트까지 끊는다.
  const result = pickSpreadsheet(ACCESS)
  mock.timers.tick(DEFAULT_TIMEOUT_MS - 1)
  await arrive(succeed)
  assert.equal(scripts.length, 1)
  pickers[0].callback({ action: 'cancel' })
  assert.equal(await result, null)
})

test('취소한_뒤_스크립트가_실패해도_다음에는_처음부터_다시_불러온다', async () => {
  const { signal, cancel } = createAbort()
  const canceled = pickSpreadsheet(ACCESS, signal)
  cancel()
  await canceled
  scripts[0].onerror()
  await flush()
  assert.equal(scripts[0].isAttached, false)

  const { result, picker } = await open()
  assert.equal(scripts.length, 2)
  picker.callback({ action: 'cancel' })
  assert.equal(await result, null)
})
