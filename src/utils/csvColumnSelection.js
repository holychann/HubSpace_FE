// 조회 결과에 표시할 컬럼 수 상한. 백엔드 FileDatasetParser 와 같은 값이다.
export const MAX_DISPLAY_COLUMNS = 3

// 새 파일의 헤더에 남아 있는 컬럼만 순서대로 남긴다. 표시 컬럼은 검색 컬럼과 겹치지 않게 한다.
// 첫 업로드에는 이벤트의 기존 설정을, 이후 파일 변경에는 사용자가 현재 선택한 값을 넘긴다.
// 상한이 생기기 전에 4개 이상 고른 설정도 자르지 않는다. 무엇을 뺄지는 운영자가 고른다.
export const keepAvailableColumns = ({ searchColumns, displayColumns }, headers) => {
  const available = new Set(headers)
  const nextSearch = searchColumns.filter((column) => available.has(column))
  const nextDisplay = displayColumns.filter(
    (column) => available.has(column) && !nextSearch.includes(column),
  )

  return { searchColumns: nextSearch, displayColumns: nextDisplay }
}

// 고른 컬럼은 빼고, 고르지 않은 컬럼은 상한 안에서만 더한다.
export const toggleDisplayColumn = (displayColumns, column) => {
  if (displayColumns.includes(column)) return displayColumns.filter((name) => name !== column)
  return displayColumns.length < MAX_DISPLAY_COLUMNS ? [...displayColumns, column] : displayColumns
}
