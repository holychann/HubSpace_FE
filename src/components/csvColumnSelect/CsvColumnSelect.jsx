import './CsvColumnSelect.css'
import { useCallback, useState } from 'react'
import EventDropdown from '../eventDropdown/EventDropdown'
import { Icon } from '../icon/Icon'
// 다크 테마에서 선 색을 바꿀 수 있게 SVG 를 직접 그린다.
import DisplayColumnRemoveIcon from '../../assets/detail/display-column-remove.svg?react'
import InfoIcon from '../../assets/create/create-info.svg?react'
import { MAX_DISPLAY_COLUMNS, toggleDisplayColumn } from '../../utils/csvColumnSelection'
import { getDuplicateKeyNotice } from '../../utils/csvDuplicateKeys'
import { getUnsearchableRowNotice } from '../../utils/csvUnsearchableRows'
import { useDismissableList } from '../../utils/useDismissableList'

const EMPTY_SEARCH_VALUE = ['선택', '선택', '선택']
const NO_DUPLICATE_KEY_GROUPS = []

// 고르는 칸 아래의 한 줄 안내. 저장을 막지 않는 참고 정보라 아이콘과 글자만 둔다. isCaution 이면 주의 색이다.
function ColumnHint({ notice, isCaution = false }) {
  return (
    <div className={`csvColumnSelect__hint ${isCaution ? 'csvColumnSelect__hint--caution' : ''}`}>
      <InfoIcon className='csvColumnSelect__hintIcon' aria-hidden='true' />
      <div className='csvColumnSelect__hintText'>
        <span className='csvColumnSelect__hintLead'>{notice.emphasis}</span>
        {notice.secondary && (
          <span className='csvColumnSelect__hintHelp'>{notice.secondary}</span>
        )}
      </div>
    </div>
  )
}

// CSV 생성·파일 변경 화면이 함께 쓰는 검색(조회) 컬럼·표시 컬럼 선택 섹션.
// searchValue 는 EventDropdown 형식(3칸, 빈 칸은 '선택')이고 displayValue 는 선택된 컬럼 목록이다.
// duplicateKeyGroups: 고른 조회 항목의 값이 서로 같은 행 묶음(findDuplicateLookupKeys 의 결과). 있으면 드롭다운 아래에 알린다.
// unsearchableRows: 고른 조회 항목이 비어 저장되지 않는 행(findUnsearchableRows 의 결과). 신청자로 보이는 행이 있으면 같은 자리에 알린다.
// displayNotice: 표시할 정보를 고르는 칸 아래에 주의 색으로 둘 한 문장. 다시 고른 시트나 탭에 없어 빠진 표시 항목을 알릴 때 넘긴다.
// notice: 카드 맨 위에 둘 안내. 저장된 항목이 시트에서 없어졌을 때처럼 다시 골라야 하는 까닭을 알릴 때 넘긴다.
export default function CsvColumnSelect({
  columns,
  searchValue,
  onSearchChange,
  displayValue,
  onDisplayChange,
  disabled = false,
  duplicateKeyGroups = NO_DUPLICATE_KEY_GROUPS,
  unsearchableRows = null,
  displayNotice = null,
  notice = null,
}) {
  // 연 시점의 columns 를 기억해, 새 파일을 읽어 columns 가 바뀌면 목록이 닫히게 한다.
  const [openedColumns, setOpenedColumns] = useState(null)
  const isDisabled = disabled || columns.length === 0
  const isDisplayOpen = openedColumns === columns && !isDisabled
  const closeDisplay = useCallback(() => setOpenedColumns(null), [])
  const { containerRef, toggleRef, closeAndFocusToggle } = useDismissableList(isDisplayOpen, closeDisplay)
  // 파일이 없으면 이전 선택값을 보여주지 않는다. 다음 파일을 읽을 때 페이지가 기준으로 다시 쓴다.
  const shownSearch = columns.length ? searchValue : EMPTY_SEARCH_VALUE
  const shownDisplay = columns.length ? displayValue : []

  // 실제 선택된 필드만
  const validFields = searchValue.filter((v) => v !== '선택')

  // 표시 필드로 선택 가능한 컬럼 (조회 필드와 중복 제외)
  const displayColumnOptions = columns.filter((col) => !validFields.includes(col))

  // 저장을 막지 않는 참고 안내다. 파일이 없으면 이전 파일의 결과를 보여주지 않는다.
  const duplicateNotice = columns.length
    ? getDuplicateKeyNotice(duplicateKeyGroups, validFields.length)
    : null
  const unsearchableNotice = columns.length ? getUnsearchableRowNotice(unsearchableRows) : null

  // 조회 필드와 중복된 표시 필드는 선택 해제한다.
  const handleSearchChange = (nextValue) => {
    onSearchChange(nextValue)
    const nextDisplay = displayValue.filter((column) => !nextValue.includes(column))
    if (nextDisplay.length !== displayValue.length) onDisplayChange(nextDisplay)
  }

  const toggleDisplayDropdown = () => {
    if (isDisabled) return
    setOpenedColumns((prev) => (prev === columns ? null : columns))
  }

  const handleSelectDisplayColumn = (value) => {
    onDisplayChange(toggleDisplayColumn(displayValue, value))
  }

  return (
    <div className='csvColumnSelect'>
      {notice}
      <div className='csvColumnSelect__header'>
        <div className='csvColumnSelect__title'>
          <div className='csvColumnSelect__title--title'>조회에 사용할 정보</div>
          <div className='csvColumnSelect__title--notice'>2개 이상 필수</div>
        </div>

        <div className='csvColumnSelect__infoBox'>
          <div className='csvColumnSelect__info'>
            신청자 확인에 사용할 정보를 선택해 주세요.
            <span className='csvColumnSelect__infoExample'>예: 이름, 학번, 사번</span>
          </div>
          {/*<div className='csvColumnSelect__info--notice'>*/}
          {/*  생성 후 변경 불가*/}
          {/*</div>*/}
        </div>

        <div className='csvColumnSelect__field'>
          <EventDropdown
            columns={columns.length ? columns : ['선택']}
            value={shownSearch}
            onChange={handleSearchChange}
            disabled={isDisabled}
          />
          {/* 화면 낭독기가 새로 생긴 안내를 읽도록 status 영역은 항상 두고 내용만 바꾼다. */}
          <div role='status' aria-live='polite'>
            {unsearchableNotice && <ColumnHint notice={unsearchableNotice} />}
            {duplicateNotice && <ColumnHint notice={duplicateNotice} />}
          </div>
        </div>
      </div>

      <div className='csvColumnSelect__header'>
        <div className='csvColumnSelect__title'>
          <div className='csvColumnSelect__title--title'>조회 결과에 표시할 정보</div>
          <div className='csvColumnSelect__title--notice csvColumnSelect__title--optional'>
            선택, 최대 {MAX_DISPLAY_COLUMNS}개
          </div>
        </div>

        <div className='csvColumnSelect__infoBox'>
          <div className='csvColumnSelect__info'>
            조회 결과에 보여줄 정보를 선택해 주세요.
            <span className='csvColumnSelect__infoExample'>예: 합격 여부</span>
          </div>
          {/*<div className='csvColumnSelect__info--notice'>*/}
          {/*  생성 후 변경 불가*/}
          {/*</div>*/}
        </div>

        <div ref={containerRef} className='csvColumnSelect-display__field'>
          <button
            type='button'
            ref={toggleRef}
            className={`csvColumnSelect-display__toggle ${
              shownDisplay.length ? 'csvColumnSelect-display__toggle--selected' : ''
            } ${
              isDisabled ? 'csvColumnSelect-display__toggle--disabled' : ''
            }`}
            onClick={toggleDisplayDropdown}
            disabled={isDisabled}
            aria-expanded={isDisplayOpen}
            aria-controls='csvColumnSelect-display-options'
          >
            <div
              className={`csvColumnSelect-display__title ${
                shownDisplay.length ? 'csvColumnSelect-display__title--selected' : ''
              }`}
            >
              {shownDisplay.length ? `${shownDisplay.length}개 선택됨` : '표시할 정보 선택'}
            </div>
            <Icon
              name='detail-field'
              height={4}
              className={`csvColumnSelect-display__arrow ${isDisplayOpen ? 'open' : ''}`}
            />
          </button>

          {isDisplayOpen && (
            <div id='csvColumnSelect-display-options' className='csvColumnSelect-display__content'>
              <div className='csvColumnSelect-display__options'>
                {displayColumnOptions.length === 0 && (
                  <div className='csvColumnSelect-display__empty'>선택 가능한 컬럼이 없습니다.</div>
                )}
                {displayColumnOptions.map((col) => {
                  const isSelected = shownDisplay.includes(col)
                  // 상한까지 고르면 나머지는 막고, 고른 항목은 뺄 수 있게 둔다.
                  const isBlocked = !isSelected && shownDisplay.length >= MAX_DISPLAY_COLUMNS
                  return (
                    <label
                      key={col}
                      className={`csvColumnSelect-display__item ${
                        isSelected ? 'csvColumnSelect-display__item--selected' : ''
                      } ${isBlocked ? 'csvColumnSelect-display__item--disabled' : ''}`}
                    >
                      <input
                        type='checkbox'
                        className='csvColumnSelect-display__checkbox'
                        checked={isSelected}
                        disabled={isBlocked}
                        onChange={() => handleSelectDisplayColumn(col)}
                      />
                      <span>{col}</span>
                    </label>
                  )
                })}
              </div>
              <div className='csvColumnSelect-display__actions'>
                <button
                  type='button'
                  className='csvColumnSelect-display__action csvColumnSelect-display__action--clear'
                  onClick={() => onDisplayChange([])}
                  disabled={shownDisplay.length === 0}
                >
                  전체 해제
                </button>
                <button
                  type='button'
                  className='csvColumnSelect-display__action csvColumnSelect-display__action--done'
                  onClick={closeAndFocusToggle}
                >
                  선택 완료
                </button>
              </div>
            </div>
          )}

          {shownDisplay.length > 0 && (
            <div className='csvColumnSelect-display__chips' aria-label='선택된 표시 컬럼'>
              {shownDisplay.map((column) => (
                <button
                  key={column}
                  type='button'
                  className='csvColumnSelect-display__chip'
                  onClick={() => handleSelectDisplayColumn(column)}
                  disabled={isDisabled}
                  aria-label={`${column} 표시 컬럼 제거`}
                >
                  <span>{column}</span>
                  <DisplayColumnRemoveIcon className='csvColumnSelect-display__chipRemove' aria-hidden='true' />
                </button>
              ))}
            </div>
          )}
        </div>
        {/* 문장이 고르는 칸(최대 280px)보다 길어 칸 밖에서 카드 폭을 모두 쓴다. */}
        <div role='status' aria-live='polite'>
          {displayNotice && <ColumnHint notice={{ emphasis: displayNotice }} isCaution />}
        </div>
      </div>
    </div>
  )
}
