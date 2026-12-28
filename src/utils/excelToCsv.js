// 엑셀 파일(.xlsx, .xls)의 첫 번째 시트를 UTF-8 CSV 문자열로 바꾼다. 그 뒤는 기존 CSV 흐름(파서·서버)을 그대로 탄다.
// - 셀은 원시 값이 아니라 엑셀 화면에 보이는 표시 문자열로 쓴다(학번 앞자리 0, 날짜).
// - CSV 의 N번째 줄이 엑셀의 N행이 되게 빈 행도 빈 줄로 남긴다. 검증 오류의 행 번호로 엑셀에서 행을 찾기 때문이다.
// SheetJS 를 불러오므로 화면 코드는 이 파일을 엑셀 파일을 고를 때만 동적으로 불러온다.
import { CFB, SSF, read } from 'xlsx'
import { formatExcelNumber, KOREAN_BUILTIN_FORMATS } from './excelNumberFormat.js'

const ERRORS = {
  emptyFile: '파일이 비어 있습니다.',
  notExcel: '엑셀 파일 형식이 아닙니다. 엑셀에서 열어 Excel 통합 문서(.xlsx)로 다시 저장해 주세요.',
  password: '암호가 걸린 엑셀 파일은 읽을 수 없습니다. 엑셀에서 암호를 해제한 뒤 다시 올려 주세요.',
  broken: '엑셀 파일을 읽을 수 없습니다. 파일이 손상되었을 수 있으니 엑셀에서 열어 다시 저장해 주세요.',
  titleRow: '1행의 표 제목을 지워 주세요.',
}

// 파일 앞부분으로 형식을 가린다. SheetJS 는 엑셀이 아닌 파일도 글자로 읽어 버리므로 먼저 거른다.
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04] // .xlsx
const CFB_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] // .xls, 암호가 걸린 .xlsx

const startsWith = (data, signature) => signature.every((byte, index) => data[index] === byte)

// 셀 오류 값의 표시 문자열 (SheetJS 오류 번호 기준)
const ERROR_TEXT = {
  0x00: '#NULL!',
  0x07: '#DIV/0!',
  0x0f: '#VALUE!',
  0x17: '#REF!',
  0x1d: '#NAME?',
  0x24: '#NUM!',
  0x2a: '#N/A',
  0x2b: '#GETTING_DATA',
}

const escapeXml = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const IMPLICIT_FORMAT_ID = new RegExp(
  `\\bnumFmtId="(${Object.keys(KOREAN_BUILTIN_FORMATS).join('|')})"`,
)

// 한국어 Excel 은 31번 등 일부 기본 서식을 정의 없이 번호로만 저장한다. SheetJS 가 이를 미국식으로 보여 주므로
// 읽기 전에 styles.xml 에 한국어 정의를 넣는다. 그런 번호를 쓰지 않는 파일은 그대로 둔다.
const addKoreanBuiltinFormats = (data) => {
  const zip = CFB.read(data, { type: 'array' })
  const styles = CFB.find(zip, '/xl/styles.xml')
  if (!styles?.content) return data

  const xml = new TextDecoder().decode(styles.content)
  if (!IMPLICIT_FORMAT_ID.test(xml)) return data

  const defined = new Set([...xml.matchAll(/<(?:\w+:)?numFmt\b[^>]*\bnumFmtId="(\d+)"/g)].map((m) => m[1]))
  const prefix = xml.match(/<(\w+:)?styleSheet\b/)?.[1] ?? ''
  const additions = Object.entries(KOREAN_BUILTIN_FORMATS)
    .filter(([id]) => !defined.has(id))
    .map(([id, code]) => `<${prefix}numFmt numFmtId="${id}" formatCode="${escapeXml(code)}"/>`)
    .join('')

  let next
  if (/<(?:\w+:)?numFmts\b[^>]*\/>/.test(xml)) {
    next = xml.replace(/<((?:\w+:)?numFmts)\b([^>]*)\/>/, `<$1$2>${additions}</$1>`)
  } else if (/<(?:\w+:)?numFmts\b[^>]*>/.test(xml)) {
    next = xml.replace(/<(?:\w+:)?numFmts\b[^>]*>/, (open) => open + additions)
  } else {
    next = xml.replace(/<(?:\w+:)?styleSheet\b[^>]*>/, (open) => `${open}<${prefix}numFmts>${additions}</${prefix}numFmts>`)
  }

  styles.content = new TextEncoder().encode(next)
  styles.size = styles.content.length
  return CFB.write(zip, { fileType: 'zip', type: 'array', compression: false })
}

// SheetJS 는 .xlsx 를 읽을 때만 서식 표를 기본값으로 되돌리고 .xls 를 읽을 때는 그대로 쓴다.
// 앞서 읽은 파일의 서식이 남지 않게 .xls 를 읽기 전에 기본표로 되돌리고, 번호만 저장되는 한국어 기본 서식을 넣는다.
const DEFAULT_FORMAT_TABLE = { ...SSF.get_table() }

const prepareLegacyFormatTable = () => {
  SSF.load_table(DEFAULT_FORMAT_TABLE)
  for (const [id, format] of Object.entries(KOREAN_BUILTIN_FORMATS)) SSF.load(format, Number(id))
}

const readWorkbook = (data) => {
  if (data.length === 0) throw new Error(ERRORS.emptyFile)
  const isZip = startsWith(data, ZIP_SIGNATURE)
  if (!isZip && !startsWith(data, CFB_SIGNATURE)) throw new Error(ERRORS.notExcel)

  try {
    if (!isZip) prepareLegacyFormatTable()
    return read(isZip ? addKoreanBuiltinFormats(data) : data, {
      type: 'array',
      dense: true,
      cellNF: true,
      cellFormula: false,
      cellHTML: false,
      dateNF: 'yyyy-mm-dd',
    })
  } catch (error) {
    // .xlsx 는 'File is password-protected', .xls 는 'Encryption Flags/AlgID mismatch' 처럼 알린다.
    if (/password|encrypt/i.test(String(error?.message ?? error))) throw new Error(ERRORS.password)
    throw new Error(ERRORS.broken)
  }
}

const cellText = (cell, date1904) => {
  if (!cell) return ''
  switch (cell.t) {
    case 's':
      return String(cell.v ?? '')
    case 'b':
      return cell.v ? 'TRUE' : 'FALSE'
    case 'e':
      return cell.w ?? ERROR_TEXT[cell.v] ?? '#N/A'
    case 'n':
      // 서식이 없으면(다른 나라의 정의 없는 기본 서식 등) SheetJS 가 만든 표시 문자열을 쓴다.
      if (cell.z === undefined && cell.w !== undefined) return cell.w
      try {
        return formatExcelNumber(cell.z, cell.v, { date1904 })
      } catch {
        // SSF 가 해석하지 못하는 서식이면 셀 하나 때문에 파일 전체를 거부하지 않고 값만 쓴다.
        return String(cell.v)
      }
    default:
      return cell.w ?? String(cell.v ?? '')
  }
}

const isBlank = (text) => text.trim() === ''

const hasContent = (sheet, date1904) =>
  (sheet?.['!data'] ?? []).some((row) => row?.some((cell) => !isBlank(cellText(cell, date1904))))

/**
 * 화면에 보이는 첫 번째 시트를 표시 문자열 2차원 배열로 읽는다.
 * rows[N-1] 이 엑셀의 N행이다. 빈 행은 [] 이고, 나머지 행은 내용이 있는 마지막 열까지 같은 길이로 맞춘다.
 * 아래·오른쪽 끝의 빈 행·열(공백뿐인 셀 포함)은 넣지 않는다.
 * @param {Uint8Array} data 엑셀 파일 바이트
 * @returns {{ rows: string[][], sheetName: string, dataSheetNames: string[] }}
 *   dataSheetNames 는 화면에 보이는 시트 중 내용이 있는 시트 이름이다(시트 순서).
 */
export const readFirstSheet = (data) => {
  const workbook = readWorkbook(data)
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904)
  const visibleNames = workbook.SheetNames.filter((_, index) => !workbook.Workbook?.Sheets?.[index]?.Hidden)
  if (visibleNames.length === 0) throw new Error(ERRORS.broken)

  const sheetName = visibleNames[0]
  // 빈 행·셀은 배열의 빈 자리로 오므로 map 대신 Array.from 으로 모든 자리를 채운다.
  const texts = Array.from(workbook.Sheets[sheetName]?.['!data'] ?? [], (row) =>
    Array.from(row ?? [], (cell) => cellText(cell, date1904)),
  )

  let lastRow = -1
  let lastColumn = -1
  texts.forEach((row, rowIndex) => {
    row.forEach((text, columnIndex) => {
      if (isBlank(text)) return
      lastRow = rowIndex
      lastColumn = Math.max(lastColumn, columnIndex)
    })
  })

  const rows = texts.slice(0, lastRow + 1).map((row) => {
    const cells = Array.from({ length: lastColumn + 1 }, (_, index) => row[index] ?? '')
    return cells.every(isBlank) ? [] : cells
  })
  while (rows.length < lastRow + 1) rows.push([])

  const dataSheetNames = visibleNames.filter((name) =>
    name === sheetName ? rows.length > 0 : hasContent(workbook.Sheets[name], date1904),
  )
  return { rows, sheetName, dataSheetNames }
}

const filledCount = (row) => row.filter((text) => !isBlank(text)).length

// 1행이 절반도 차 있지 않고 아래에 절반 이상 찬 줄이 있으면 1행을 표 제목으로 본다.
// 이런 1행에는 빈 항목 이름이 있어 어차피 거부되므로, 받을 수 있는 파일을 막지 않고 안내만 바꾼다.
export const hasTitleRow = ([first, ...rest]) =>
  filledCount(first) * 2 < first.length && rest.some((row) => filledCount(row) * 2 >= first.length)

const toCsvField = (text) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

/** RFC 4180 CSV 로 쓴다. 빈 행([])은 빈 줄이 된다. */
export const rowsToCsv = (rows) => rows.map((row) => `${row.map(toCsvField).join(',')}\r\n`).join('')

/**
 * 엑셀 파일을 CSV 문자열로 바꾼다.
 * 읽을 수 없거나, 첫 번째 시트·1행이 비어 있거나, 1행이 표 제목이면 이유를 담은 Error 를 던진다.
 * @param {ArrayBuffer | Uint8Array} buffer 엑셀 파일 바이트
 * @returns {{ csv: string, sheetName: string, dataSheetNames: string[] }}
 */
export const excelToCsv = (buffer) => {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const { rows, sheetName, dataSheetNames } = readFirstSheet(data)

  if (rows.length === 0) {
    const hint = dataSheetNames.length > 0 ? ' 명단이 있는 시트를 맨 앞으로 옮긴 뒤 다시 올려 주세요.' : ''
    throw new Error(`첫 번째 시트('${sheetName}')에 내용이 없습니다.${hint}`)
  }
  if (rows[0].length === 0) {
    throw new Error(`1행(헤더)이 비어 있습니다. 첫 번째 시트('${sheetName}')의 1행에 항목 이름을 적어 주세요.`)
  }
  if (hasTitleRow(rows)) throw new Error(ERRORS.titleRow)

  return { csv: rowsToCsv(rows), sheetName, dataSheetNames }
}
