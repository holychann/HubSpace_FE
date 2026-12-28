import './CsvPreview.css'

// CSV 생성·파일 변경 화면이 함께 쓰는 첨부 파일 미리보기. columns 가 비어 있으면 빈 상태를 보여준다.
// savedRowCount: 고른 조회 항목으로 저장될 행 수. 항목을 고르기 전이면 null 이고, 파일의 행 수와 다를 때만 함께 보여준다.
// title, description, emptyTitle, emptyDescription: 시트로 만드는 화면처럼 문구가 다를 때 넘긴다. emptyDescription 이 null 이면 그리지 않는다.
export default function CsvPreview({
  fileName,
  rowCount,
  savedRowCount = null,
  columns,
  previewRows,
  showDescription = true,
  title = '첨부 파일 미리보기',
  description = '업로드한 데이터의 헤더와 상위 5개 행을 바로 확인할 수 있습니다.',
  emptyTitle = '파일을 먼저 업로드 해주세요',
  emptyDescription = '엑셀 파일(.xlsx, .xls)을 첨부하면 이 영역에 데이터 미리보기가 표시됩니다.',
}) {
  return (
    <div className='csvPreview'>
      <div className='csvPreview__header'>
        <div className='csvPreview__heading'>
          <div className='csvPreview__title'>{title}</div>
          {showDescription && <div className='csvPreview__content'>{description}</div>}
        </div>
        {columns.length > 0 && (
          <div className='csvPreview__meta'>
            <div className='csvPreview__fileName'>{fileName}</div>
            <div className='csvPreview__stats'>
              <span>
                {savedRowCount === null || savedRowCount === rowCount
                  ? `${rowCount}개 행`
                  : `${rowCount}개 행 중 ${savedRowCount}개 저장`}
              </span>
              <span>{`${columns.length}개 컬럼`}</span>
            </div>
          </div>
        )}
      </div>

      {columns.length > 0 ? (
        <div className='csvPreview__tableWrap'>
          <div className='csvPreview__tableTop'>
            <div className='csvPreview__tableLabel'>Preview Data</div>
            <div className='csvPreview__tableHint'>표시는 상위 5개 행으로 제한됩니다</div>
          </div>
          <div className='csvPreview__table'>
            <table>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, idx) => (
                  <tr key={idx}>
                    {columns.map((_, i) => (
                      <td key={i}>{row[i] ?? '-'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className='csvPreview__empty'>
          <div className='csvPreview__emptyTitle'>{emptyTitle}</div>
          {emptyDescription && (
            <div className='csvPreview__emptyDescription'>{emptyDescription}</div>
          )}
        </div>
      )}
    </div>
  )
}
