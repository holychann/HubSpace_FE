// 엑셀 → CSV 변환을 화면 스레드 밖에서 한다. 5만 행이면 변환에 1초 가까이 걸려 화면이 멈추기 때문이다.
// 받는 값: 엑셀 파일 ArrayBuffer. 보내는 값: { ok: true, csv, sheetName, dataSheetNames } 또는 { ok: false, message }
import { excelToCsv } from './excelToCsv.js'

self.onmessage = (event) => {
  try {
    self.postMessage({ ok: true, ...excelToCsv(event.data) })
  } catch (error) {
    self.postMessage({ ok: false, message: error?.message ?? String(error) })
  }
}
