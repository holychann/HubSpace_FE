// 확인할 행(조회 항목이 빈 행, 조회 정보가 겹친 행)을 알리는 문장. 대시보드 카드의 반영 안내(sheetSync.js)와
// 만들기, 상세정보의 항목 고르기 칸(csvUnsearchableRows.js, csvDuplicateKeys.js)이 함께 써서 말이 갈라지지 않게 한다.
import { getSubjectParticle } from './koreanParticle.js'
import { SHEET_SYNC_COPY } from './sheetCopy.js'

const COPY = SHEET_SYNC_COPY.issues

// 행 수에만 쓴다. 행 번호는 시트와 엑셀에 보이는 대로 쉼표 없이 적는다.
export const formatCount = (count) => count.toLocaleString('ko-KR')

const nameRows = (rowNumbers) =>
  rowNumbers
    .slice(0, 2)
    .map((rowNumber) => `${rowNumber}행`)
    .join(', ')

// 두 행까지 모두 적고, 세 행부터 앞의 두 행과 전체 개수로 줄인다.
const summarizeRows = (rowNumbers, rowCount) =>
  rowCount > 2 ? COPY.manyRows(nameRows(rowNumbers), formatCount(rowCount)) : nameRows(rowNumbers)

/**
 * 조회 항목이 비어 조회할 수 없는 행의 문장
 * @param {number[]} rowNumbers 앞에서부터의 행 번호. 두 개까지만 쓴다
 * @param {number} rowCount 전체 행 수
 * @param {string[]} columns 그 행들에서 비어 있는 조회 항목
 * @returns {{ text: string, strong: string }} strong 은 text 의 맨 앞에서 행을 가리키는 부분이다
 */
export const getMissingRowsText = ({ rowNumbers, rowCount, columns }) => {
  const rows = summarizeRows(rowNumbers, rowCount)
  const column = columns.length === 1 ? columns[0] : COPY.mixedColumn
  return { text: COPY.missing(rows, `${column}${getSubjectParticle(column)}`), strong: rows }
}

/**
 * 조회 정보가 서로 같은 행의 문장
 * @param {number[]} rowNumbers 첫 묶음의 행 번호. 두 개까지만 쓴다
 * @param {number} rowCount 첫 묶음의 전체 행 수
 * @param {number} groupCount 전체 묶음 수
 * @returns {{ text: string, strong: string }}
 */
export const getDuplicateRowsText = ({ rowNumbers, rowCount, groupCount }) => {
  const rows =
    groupCount > 1
      ? COPY.manyGroups(nameRows(rowNumbers), formatCount(groupCount - 1))
      : summarizeRows(rowNumbers, rowCount)
  return { text: COPY.duplicate(rows), strong: rows }
}
