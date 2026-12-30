// 업로드 칸에서 고른 엑셀 파일을 CSV File 로 바꾼다. 바꾼 File 은 기존 CSV 흐름(미리보기 파서, 서버 업로드)을 그대로 탄다.
// 변환은 Web Worker 에서 한다. SheetJS 는 Worker 파일에만 묶이므로 엑셀 파일을 고를 때만 내려받는다.

const LOAD_ERROR = '엑셀 파일을 읽는 도구를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
const READ_ERROR = '엑셀 파일을 읽을 수 없습니다. 파일이 손상되었을 수 있으니 엑셀에서 열어 다시 저장해 주세요.'

const EXCEL_FILE_NAME = /\.(xlsx|xls)$/i
// 올릴 수 있는 파일은 엑셀뿐이다. CSV·TSV 는 엑셀로 일원화하면서 막아 두었다.
// 다시 받으려면 이 값과 UPLOAD_ACCEPT 에 csv, tsv 를 더한다. 읽는 흐름(구분자 판별, 파서)은 그대로 남아 있다.
const UPLOAD_FILE_NAME = EXCEL_FILE_NAME

// 업로드 칸의 accept 값
export const UPLOAD_ACCEPT = '.xlsx,.xls'

// 올릴 수 없는 형식을 골랐을 때 알리는 문구. CSV·TSV 를 가진 운영진이 바로 바꿀 수 있게 방법을 함께 적는다.
export const UPLOAD_TYPE_ERROR =
  '엑셀 파일(.xlsx, .xls)만 첨부할 수 있습니다. CSV·TSV 파일은 엑셀에서 열어 Excel 통합 문서(.xlsx)로 저장해 주세요.'

// 올릴 수 있는 크기. 사용자의 엑셀이 아니라 바꾼 CSV(서버에 보내는 파일)를 잰다.
// 서버는 요청 전체를 25MB 까지 받는다(Nginx 두 곳의 client_max_body_size, Spring multipart 두 값). 넘으면 브라우저가 까닭을 읽지 못하고 실패한다.
// 요청에는 파일 말고도 페이지 이름, 고른 항목 이름(최대 6개), multipart 경계가 들어가므로 1MB 를 남긴다.
// 엑셀 셀은 32,767자까지라 항목 이름 6개가 모두 가장 긴 한글이어도 0.6MB 를 넘지 않는다.
export const MAX_UPLOAD_BYTES = 24 * 1024 * 1024

export const UPLOAD_SIZE_ERROR =
  '명단의 내용이 너무 많아 올릴 수 없습니다. 조회에 쓰지 않는 열을 지우고 다시 첨부해 주세요.'

export const isExcelFileName = (name) => EXCEL_FILE_NAME.test(name)

export const isUploadFileName = (name) => UPLOAD_FILE_NAME.test(name)

export const isUploadSize = (bytes) => bytes <= MAX_UPLOAD_BYTES

/** 데이터가 있는 시트가 둘 이상이면 어느 시트를 읽었는지 알리는 문구, 아니면 null */
export const sheetNotice = ({ sheetName, dataSheetNames }) =>
  dataSheetNames.length > 1
    ? `시트 ${dataSheetNames.length}개 중 첫 번째 시트 '${sheetName}'만 읽었어요`
    : null

// 파일마다 Worker 를 새로 띄우고 결과를 받으면 닫는다. buffer 는 복사하지 않고 Worker 로 넘긴다.
const convertInWorker = (buffer) =>
  new Promise((resolve, reject) => {
    let worker
    try {
      worker = new Worker(new URL('./excelToCsv.worker.js', import.meta.url), { type: 'module' })
    } catch {
      reject(new Error(LOAD_ERROR))
      return
    }

    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.ok) resolve(data)
      else reject(new Error(data.message))
    }
    // 스크립트를 받지 못하면 message 가 없는 error 가, 변환 중 예기치 못한 오류면 message 가 있는 error 가 온다.
    worker.onerror = (event) => {
      event.preventDefault()
      worker.terminate()
      reject(new Error(event.message ? READ_ERROR : LOAD_ERROR))
    }
    worker.postMessage(buffer, [buffer])
  })

/**
 * 엑셀 파일을 UTF-8 CSV File 로 바꾼다. File 이름은 운영진이 올린 원래 이름(명단.xlsx)을 그대로 둔다.
 * 서버는 .tsv 로 끝나지 않는 이름을 쉼표 구분으로 읽고, 이 이름을 '현재 파일'로 보여 준다.
 * 읽을 수 없으면 이유를 담은 Error 를 던진다.
 * @param {File} file 엑셀 파일
 * @returns {Promise<{ file: File, sheetName: string, dataSheetNames: string[] }>}
 */
export const convertExcelFile = async (file) => {
  let buffer
  try {
    buffer = await file.arrayBuffer()
  } catch {
    throw new Error('파일을 읽을 수 없습니다.')
  }

  const { csv, sheetName, dataSheetNames } = await convertInWorker(buffer)
  return { file: new File([csv], file.name, { type: 'text/csv' }), sheetName, dataSheetNames }
}
