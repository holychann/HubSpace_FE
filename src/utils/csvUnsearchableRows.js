// FILE 명단에서 고른 조회 항목의 값이 비어 저장되지 않는 행을 찾는다. 생성·명단 교체 화면의 사전 안내에 쓴다.
// 백엔드(FileDatasetParser#isSearchable)는 조회 항목 값이 하나라도 빈 행을 명단에서 뺀다. 여기서도 같은 기준으로 센다.
import { javaTrim } from './csvDatasetParser.js'
import { getSearchColumnIndexes, isBlankLookupValue } from './csvDuplicateKeys.js'

// FALSE 는 채운 칸으로 세지 않는다(백엔드 SheetRowCheck#looksLikeApplicant 와 같은 기준). 구글 시트와 엑셀에서
// 체크하지 않은 체크박스의 값이고, 체크박스는 빈 행까지 미리 넣어 두는 일이 흔하다.
const isFilled = (cell) => !isBlankLookupValue(cell) && javaTrim(cell) !== 'FALSE'

// 명단 아래의 합계·정산 행은 빠지는 것이 맞으므로 알리지 않는다.
// 조회 항목이 하나라도 있거나 칸이 절반 이상 차 있으면 신청자 행으로 본다.
const looksLikeApplicant = (cells, blankCount, searchColumnCount) =>
  blankCount < searchColumnCount || cells.filter(isFilled).length * 2 >= cells.length

/**
 * 조회 항목이 2~3개로 올바르게 선택됐을 때만 검사하고, 아니면 null 을 돌려준다.
 * @param {{ headers: string[], rows: { rowNumber: number, cells: string[] }[], searchColumns: string[] }} dataset
 * @returns {{ searchableCount: number, missingRows: { rowNumber: number, columns: string[] }[] } | null}
 *   searchableCount 는 서버가 저장할 행 수, missingRows 는 신청자로 보이는데 빠지는 행과 그 행의 비어 있는 조회 항목이다.
 */
export const findUnsearchableRows = ({ headers, rows, searchColumns }) => {
  const columnIndexes = getSearchColumnIndexes(headers, searchColumns)
  if (columnIndexes === null) return null

  let searchableCount = 0
  const missingRows = []
  for (const { rowNumber, cells } of rows) {
    const columns = searchColumns.filter((_, order) => isBlankLookupValue(cells[columnIndexes[order]]))
    if (columns.length === 0) searchableCount += 1
    else if (looksLikeApplicant(cells, columns.length, searchColumns.length)) {
      missingRows.push({ rowNumber, columns })
    }
  }
  return { searchableCount, missingRows }
}

const toRowLabel = (rowNumbers) => {
  if (rowNumbers.length <= 3) return `${rowNumbers.join('·')}행`
  return `${rowNumbers[0]}·${rowNumbers[1]}행 등 ${rowNumbers.length}개 행`
}

/**
 * 빠지는 신청자 행 안내 문구. 어느 행이 왜 빠지는지만 한 문장으로 쓴다.
 * '합계'처럼 조회 항목 칸에 글자가 든 합계 행도 섞일 수 있어 값을 채우라고 하지는 않는다.
 * @param {ReturnType<typeof findUnsearchableRows>} result
 * @returns {{ emphasis: string } | null} 알릴 행이 없으면 null
 */
export const getUnsearchableRowNotice = (result) => {
  if (!result || result.missingRows.length === 0) return null

  const { missingRows } = result
  const blankColumns = new Set(missingRows.flatMap((row) => row.columns))
  const column = blankColumns.size === 1 ? [...blankColumns][0] : '조회 항목'

  return {
    emphasis: `${toRowLabel(missingRows.map((row) => row.rowNumber))}은 ${column} 값이 없어 조회할 수 없어요.`,
  }
}
