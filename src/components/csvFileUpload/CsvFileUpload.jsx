import './CsvFileUpload.css'
import { Icon } from '../icon/Icon'
import { UPLOAD_ACCEPT } from '../../utils/excelFile'
// 다크 테마에서 선 색을 바꿀 수 있게 SVG 를 직접 그린다.
import RemoveIcon from '../../assets/detail/display-column-remove.svg?react'

// CSV 생성·수정 화면이 함께 쓰는 데이터 파일 업로드 섹션. 파일 읽기와 검증은 각 페이지가 맡는다.
// allowDrop: 화면 전체 끌어다 놓기(useWindowFileDrop)를 지원하는 페이지만 true 로 넘겨 안내 문구에 드래그를 넣는다.
// emptyTitle·dropTitle: 파일이 없을 때의 안내 문구를 바꿀 때 넘긴다. dropTitle 은 allowDrop 일 때 데스크톱에만 보인다.
// optional: 수정 화면처럼 파일 첨부가 선택 항목일 때 true 로 넘긴다.
// onClear: 첨부한 새 파일을 취소할 수 있는 화면(수정 화면)에서만 넘긴다.
// fileNote: 파일을 읽은 뒤 '파일을 읽었어요' 대신 보여 줄 안내(예: 엑셀의 어느 시트를 읽었는지)
export default function CsvFileUpload({
  inputId,
  fileName = '',
  isReading = false,
  error = null,
  disabled = false,
  allowDrop = false,
  optional = false,
  emptyTitle = null,
  dropTitle = '파일을 끌어다 놓거나 눌러서 선택하세요',
  fileNote = null,
  onFileSelect,
  onClear = null,
}) {
  const hasFile = fileName !== ''
  // 다른 파일을 읽는 동안에는 이전 파일 대신 읽는 중 안내를 보여준다.
  const showFile = hasFile && !isReading

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    // 같은 파일을 고쳐 다시 골라도 change 이벤트가 발생하도록 값을 비운다.
    e.target.value = ''
    if (file) onFileSelect(file)
  }

  const uploadClassName = [
    'csvFileUpload__upload',
    showFile && 'csvFileUpload__upload--selected',
    error && !showFile && 'csvFileUpload__upload--error',
    disabled && 'csvFileUpload__upload--disabled',
  ]
    .filter(Boolean)
    .join(' ')

  const titleClassName = [
    'csvFileUpload__title',
    optional && 'csvFileUpload__title--optionalRow',
  ]
    .filter(Boolean)
    .join(' ')

  const hitAreaLabel = showFile
    ? `${fileName} 파일 변경`
    : (emptyTitle ?? '파일 선택')
  const clickTitle = emptyTitle ?? '눌러서 파일을 선택하세요'

  return (
    <div className='csvFileUpload'>
      <div className='csvFileUpload__header'>
        <div className={titleClassName}>
          <div className='csvFileUpload__title--title'>데이터 파일</div>
          {optional ? (
            <div className='csvFileUpload__title--optional'>선택</div>
          ) : (
            !hasFile &&
            !isReading && (
              <div className='csvFileUpload__title--step'>먼저 파일을 첨부해주세요</div>
            )
          )}
        </div>

        {/*<div className='csvFileUpload__info'>엑셀 파일만 업로드 가능합니다.</div>*/}

        {/* 상태가 바뀌어도 input 이 다시 만들어지지 않도록 컨테이너·input·label 을 그대로 유지한다.
            첨부 취소 버튼은 label 바깥(형제)에 두고 z-index 로 올려, 눌렀을 때 파일 선택 창이 열리지 않게 한다. */}
        <div className={uploadClassName}>
          <input
            id={inputId}
            className='csvFileUpload__uploadInput'
            type='file'
            accept={UPLOAD_ACCEPT}
            onChange={handleFileChange}
            disabled={disabled}
          />
          <label
            htmlFor={inputId}
            className='csvFileUpload__hitArea'
            aria-label={hitAreaLabel}
            title={showFile ? fileName : undefined}
          />
          {showFile ? (
            <>
              <span className='csvFileUpload__fileIcon' aria-hidden='true'>
                <Icon name='button-file-sheet' width={20} height={20} />
              </span>
              <span className='csvFileUpload__fileCopy'>
                <span className='csvFileUpload__fileNameRow'>
                  <span className='csvFileUpload__fileName' aria-live='polite'>
                    {fileName}
                  </span>
                  {onClear && (
                    <button
                      type='button'
                      className='csvFileUpload__clearButton'
                      aria-label='첨부 파일 취소'
                      title='첨부 취소'
                      disabled={disabled}
                      onClick={onClear}
                    >
                      <RemoveIcon className='csvFileUpload__clearIcon' aria-hidden='true' />
                    </button>
                  )}
                </span>
                <span
                  className={`csvFileUpload__fileStatus${fileNote ? ' csvFileUpload__fileStatus--notice' : ''}`}
                >
                  {fileNote ?? '파일을 읽었어요'}
                </span>
              </span>
              <span className='csvFileUpload__fileAction' aria-hidden='true'>
                <span className='csvFileUpload__text--desktop'>파일 변경</span>
                <span className='csvFileUpload__text--mobile'>변경</span>
              </span>
            </>
          ) : (
            <>
              <span className='csvFileUpload__uploadIcon' aria-hidden='true'>
                <Icon name='button-upload' width={22} height={22} />
              </span>
              <span className='csvFileUpload__uploadTitle'>
                {isReading ? (
                  '파일을 읽는 중입니다'
                ) : allowDrop ? (
                  <>
                    {/* 터치 화면에는 끌어다 놓기가 없으므로 모바일에서는 누르기만 안내한다. */}
                    <span className='csvFileUpload__text--desktop'>{dropTitle}</span>
                    <span className='csvFileUpload__text--mobile'>{clickTitle}</span>
                  </>
                ) : (
                  clickTitle
                )}
              </span>
              <span className='csvFileUpload__uploadCaption'>
                {isReading ? '잠시만 기다려 주세요.' : '엑셀 파일(.xlsx, .xls)'}
              </span>
            </>
          )}
        </div>

        {error && (
          <div className='csvFileUpload__error' role='alert'>
            <span className='csvFileUpload__errorIcon' aria-hidden='true'>
              <Icon name='button-alert' width={14} height={14} />
            </span>
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  )
}
