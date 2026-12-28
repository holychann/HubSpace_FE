// 구글 시트에서 읽은 행을 엑셀로 올린 명단과 같은 모양의 데이터로 바꾼다. 만들기와 다시 고르기 화면이 함께 쓴다.
// 행은 서버가 엑셀과 같은 규칙으로 맞춰 준다: rows[N-1] 이 시트의 N행이고, 빈 행은 [] 이며, 나머지 행은 폭이 같다.
import { parseCsvDataset } from './csvDatasetParser.js'
import { hasTitleRow, rowsToCsv } from './csvRows.js'
import { SHEET_READ_ERROR_COPY } from './sheetCopy.js'

/**
 * 엑셀과 같은 검사를 거치도록 CSV 로 바꿔 명단 파서에 넘긴다.
 * @param {string[][]} rows 고른 탭의 행
 * @param {string} label 탭 이름
 * @returns {{ dataset: ReturnType<typeof parseCsvDataset> } | { error: string }}
 */
export const toSheetDataset = (rows, label) => {
  if (rows.length === 0) return { error: SHEET_READ_ERROR_COPY.emptyTab(label) }
  if (rows[0].length === 0) return { error: SHEET_READ_ERROR_COPY.emptyFirstRow }
  if (hasTitleRow(rows)) return { error: SHEET_READ_ERROR_COPY.titleRow }

  try {
    // 파서는 이름이 .tsv 로 끝나면 탭 문자로 나누므로 탭 이름을 넘기지 않는다.
    return { dataset: parseCsvDataset(new TextEncoder().encode(rowsToCsv(rows)), 'sheet.csv') }
  } catch (error) {
    // 빈 항목 이름(2-10)과 30,000행 초과(2-11)는 파서의 문구가 SHEET_READ_ERROR_COPY 와 같다.
    return { error: error.message }
  }
}

/** 시트를 새 탭에서 여는 주소. tabId 는 탭의 sheetId 다. */
export const getSheetUrl = (spreadsheetId, tabId) =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${tabId}`
