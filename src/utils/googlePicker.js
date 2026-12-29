// 구글의 파일 선택 창(Google Picker)을 열어 스프레드시트 하나를 고르게 한다. 토큰과 앱 번호는 서버에서 받은 것을 쓴다.
// 여기서 던지는 오류의 message 는 화면에 쓰지 않는다.
import { DEFAULT_TIMEOUT_MS } from '../apis/requestTimeout.js'
import { isLocalPreviewMode, pickLocalPreviewSpreadsheet } from '../mocks/localPreview.js'
import { SHEET_PICKER_COPY } from './sheetCopy.js'

const SCRIPT_URL = 'https://apis.google.com/js/api.js'
const SHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet'
// 창의 폭과 높이(px). 정하지 않으면 넓은 화면에서 1051x650 으로 뜬다. 화면이 이보다 작으면 구글이 줄인다(높이는 480 까지).
// 창의 모양은 GooglePicker.css 가 정한다.
const PICKER_SIZE = [720, 560]

let pickerApi = null

const requestPickerApi = () => {
  const script = document.createElement('script')
  let giveUp
  const ready = new Promise((resolve, reject) => {
    giveUp = () => reject(new Error('구글 파일 선택 창을 불러오지 못했습니다.'))
    script.src = SCRIPT_URL
    script.onerror = giveUp
    script.onload = () => {
      if (window.gapi) window.gapi.load('picker', { callback: resolve, onerror: giveUp })
      else giveUp()
    }
    document.head.append(script)
  }).catch((error) => {
    // api.js 는 이미 부탁한 코드를 다시 받지 않는다. 그 기록(___jsl)까지 지워야 다시 눌렀을 때 새로 받는다.
    script.remove()
    window.gapi = undefined
    window.___jsl = undefined
    pickerApi = null
    throw error
  })
  return { ready, giveUp }
}

// signal 이 취소되면 기다리기를 그만둔다. 취소됐는지는 부른 쪽이 signal 로 본다.
const waitUnlessAborted = async (promise, signal) => {
  let stop
  const aborted = new Promise((resolve) => (stop = resolve))
  signal?.addEventListener('abort', stop)
  try {
    return await Promise.race([promise, aborted])
  } finally {
    signal?.removeEventListener('abort', stop)
  }
}

// 취소해도 받던 코드는 계속 받아 다음에 이어 쓴다. 그래서 시간은 코드가 아니라 기다리는 쪽이 부를 때마다 잰다.
const loadPickerApi = async (signal) => {
  pickerApi ??= requestPickerApi()
  const { ready, giveUp } = pickerApi
  // api.js 는 선택 창 코드를 받지 못해도 onerror 를 부르지 않으므로 시간으로도 끊는다.
  const timer = setTimeout(giveUp, DEFAULT_TIMEOUT_MS)
  try {
    await waitUnlessAborted(ready, signal)
  } finally {
    clearTimeout(timer)
  }
}

const createSheetView = (picker, label) => {
  const view = new picker.DocsView(picker.ViewId.SPREADSHEETS)
  view.setMode(picker.DocsViewMode.LIST)
  // 구글 드라이브에 올린 엑셀 파일을 가린다. 연결할 수 없는 파일이다.
  view.setMimeTypes(SHEET_MIME_TYPE)
  // 구글이 지원 중단(deprecated)으로 표시한 메서드라 있을 때만 부른다. 없어지면 이름만 구글의 기본값으로 돌아가고 창은 그대로 열린다.
  view.setLabel?.(label)
  return view
}

// 다 쓴 창을 치워 숨은 창과 넘겨준 토큰이 페이지에 남지 않게 한다. 치우지 못해도 고른 결과는 그대로 쓴다.
const disposePicker = (pickerWindow) => {
  try {
    pickerWindow?.dispose()
  } catch {
    // 이미 답을 받은 창이라 할 일이 없다.
  }
}

const openPicker = async (picker, { accessToken, appId, apiKey }, signal) => {
  let pickerWindow
  const answered = new Promise((resolve, reject) => {
    // 보기는 두 개다. 모든 시트와, 다른 사람이 공유한 시트.
    const sharedView = createSheetView(picker, SHEET_PICKER_COPY.sharedSheets)
    sharedView.setOwnedByMe(false)
    const builder = new picker.PickerBuilder()
    builder.addView(createSheetView(picker, SHEET_PICKER_COPY.allSheets))
    builder.addView(sharedView)
    builder.setLocale('ko')
    builder.setTitle(SHEET_PICKER_COPY.title)
    builder.setSize(...PICKER_SIZE)
    builder.setOAuthToken(accessToken)
    builder.setAppId(appId)
    if (apiKey) builder.setDeveloperKey(apiKey)
    builder.setCallback((answer) => {
      const action = answer[picker.Response.ACTION]
      if (action === picker.Action.PICKED) {
        const [file] = answer[picker.Response.DOCUMENTS]
        resolve({ id: file[picker.Document.ID], name: file[picker.Document.NAME] })
      } else if (action === picker.Action.CANCEL) {
        resolve(null)
      } else if (action === picker.Action.ERROR) {
        reject(new Error('구글 파일 선택 창에서 오류가 났습니다.'))
      }
    })
    pickerWindow = builder.build()
    pickerWindow.setVisible(true)
  })

  try {
    const sheet = await waitUnlessAborted(answered, signal)
    if (!signal?.aborted) return sheet
    pickerWindow.setVisible(false)
    return null
  } finally {
    // 구글이 답을 알리는 콜백이 끝난 뒤에 치운다.
    disposePicker(pickerWindow)
  }
}

/**
 * 선택 창을 불러오지 못하거나 창이 오류를 알리면 거부한다. 다시 부르면 처음부터 다시 불러온다.
 * @param {{ accessToken: string, appId: string, apiKey?: string | null }} access
 * @param {AbortSignal} [signal] 취소하면 창을 열지 않고, 이미 열었으면 닫는다
 * @returns {Promise<{ id: string, name: string } | null>} 고르지 않고 닫거나 취소하면 null
 */
export const pickSpreadsheet = async (access, signal) => {
  if (isLocalPreviewMode) return pickLocalPreviewSpreadsheet(signal)

  if (signal?.aborted) return null
  await loadPickerApi(signal)
  if (signal?.aborted) return null
  return openPicker(window.google.picker, access, signal)
}
