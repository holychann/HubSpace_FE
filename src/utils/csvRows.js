// 표의 행(문자열 2차원 배열)을 다루는 순수 함수. 엑셀 변환(excelToCsv.js)과 구글 시트(sheetDataset.js)가 함께 쓴다.
// 화면의 주 묶음에 들어가므로 여기에서 SheetJS 를 쓰는 파일을 불러오지 않는다.

export const isBlank = (text) => text.trim() === ''

const filledCount = (row) => row.filter((text) => !isBlank(text)).length

// 1행이 절반도 차 있지 않고 아래에 절반 이상 찬 줄이 있으면 1행을 표 제목으로 본다.
// 이런 1행에는 빈 항목 이름이 있어 어차피 거부되므로, 받을 수 있는 파일을 막지 않고 안내만 바꾼다.
export const hasTitleRow = ([first, ...rest]) =>
  filledCount(first) * 2 < first.length && rest.some((row) => filledCount(row) * 2 >= first.length)

const toCsvField = (text) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

/** RFC 4180 CSV 로 쓴다. 빈 행([])은 빈 줄이 된다. */
export const rowsToCsv = (rows) =>
  rows.map((row) => `${row.map(toCsvField).join(',')}\r\n`).join('')
