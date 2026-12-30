/**
 * 미리보기 머리에 적을 행 수. 항목마다 구분선으로 나눠 보인다.
 * 행 수는 늘 명단의 행 수다. 시트를 고르는 칸의 인원, 표의 행과 같은 수를 말하게 한다.
 * 고른 조회 항목이 비어 저장되지 않는 행이 있으면 저장할 행 수를 한 항목에 함께 적는다.
 * 체크박스 항목만으로 조회하면 서버는 명단으로 세지 않은 행(sheetDataset.js 의 FALSE 뿐인 행)까지 저장한다.
 * 그때는 '2개 행 중 999개 저장'이 되지 않게 저장할 행 수를 다른 항목으로 나눈다.
 * @param {number} rowCount 명단의 행 수
 * @param {number | null} savedRowCount 저장할 행 수. 조회 항목을 고르기 전이면 null
 * @returns {string[]}
 */
export const getRowCountLabels = (rowCount, savedRowCount) => {
  if (savedRowCount === null || savedRowCount === rowCount) return [`${rowCount}개 행`]
  return savedRowCount < rowCount
    ? [`${rowCount}개 행 중 ${savedRowCount}개 저장`]
    : [`${rowCount}개 행`, `${savedRowCount}개 저장`]
}
