// 구글의 파일 선택 창(Google Picker)을 열어 스프레드시트 하나를 고르게 한다. 토큰과 앱 번호는 서버에서 받은 것을 쓴다.
// 여기서 던지는 오류의 message 는 화면에 쓰지 않는다.
import { DEFAULT_TIMEOUT_MS } from '../apis/requestTimeout.js'
import { isLocalPreviewMode, pickLocalPreviewSpreadsheet } from '../mocks/localPreview.js'

const SCRIPT_URL = 'https://apis.google.com/js/api.js'
const SHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet'

// api.js 는 선택 창 코드를 받지 못해도 onerror 를 부르지 않으므로 시간으로도 끊는다.
const requestPickerApi = () => {
  const script = document.createElement('script')
  let timer
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('구글 파일 선택 창을 불러오지 못했습니다.'))
    timer = setTimeout(fail, DEFAULT_TIMEOUT_MS)
    script.src = SCRIPT_URL
    script.onerror = fail
    script.onload = () => {
      if (window.gapi) window.gapi.load('picker', { callback: resolve, onerror: fail })
      else fail()
    }
    document.head.append(script)
  })
    .catch((error) => {
      // api.js 는 이미 부탁한 코드를 다시 받지 않는다. 그 기록(___jsl)까지 지워야 다시 눌렀을 때 새로 받는다.
      script.remove()
      window.gapi = undefined
      window.___jsl = undefined
      throw error
    })
    .finally(() => clearTimeout(timer))
}

let pickerApi = null

const loadPickerApi = () => {
  pickerApi ??= requestPickerApi().catch((error) => {
    pickerApi = null
    throw error
  })
  return pickerApi
}

const createSheetView = (picker) => {
  const view = new picker.DocsView(picker.ViewId.SPREADSHEETS)
  view.setMode(picker.DocsViewMode.LIST)
  // 구글 드라이브에 올린 엑셀 파일을 가린다. 연결할 수 없는 파일이다.
  view.setMimeTypes(SHEET_MIME_TYPE)
  return view
}

const openPicker = (picker, { accessToken, appId, apiKey }) =>
  new Promise((resolve, reject) => {
    // 보기는 두 개다. 모든 시트와, 다른 사람이 공유한 시트.
    const sharedView = createSheetView(picker)
    sharedView.setOwnedByMe(false)
    const builder = new picker.PickerBuilder()
    builder.addView(createSheetView(picker))
    builder.addView(sharedView)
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
    builder.build().setVisible(true)
  })

/**
 * 선택 창을 불러오지 못하거나 창이 오류를 알리면 거부한다. 다시 부르면 처음부터 다시 불러온다.
 * @param {{ accessToken: string, appId: string, apiKey?: string | null }} access
 * @returns {Promise<{ id: string, name: string } | null>} 고르지 않고 닫으면 null
 */
export const pickSpreadsheet = async (access) => {
  if (isLocalPreviewMode) return pickLocalPreviewSpreadsheet()

  await loadPickerApi()
  return openPicker(window.google.picker, access)
}
