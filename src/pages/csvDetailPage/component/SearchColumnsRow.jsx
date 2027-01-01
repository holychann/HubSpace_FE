import { Fragment, useId, useRef } from 'react'
import PencilIcon from '../../../assets/detail/detail-input.svg?react'
import PlaceholderCount from '../../../components/searchPlaceholder/PlaceholderCount'
import PlaceholderInput from '../../../components/searchPlaceholder/PlaceholderInput'
import { getSearchPlaceholder } from '../../../utils/searchPlaceholders'
import { getUserFieldPlaceholder } from '../../userResultPage/utils/UserFieldConfig'

// '현재 설정' 카드의 조회 항목과 입력 예시 행. '입력 예시 편집'을 누르면 신청자의 조회 화면을 닮은 판에서 모든 항목의 예시를 고친다.
// FILE·SHEET·FORM 상세정보 화면이 함께 쓴다. 편집 상태(usePlaceholderEdit)는 저장 가능 여부를 계산하는 화면이 갖고,
// 여기서는 포커스와 키보드(Enter 확인, Escape 취소)만 맡는다. 만들기 화면의 판과 달리 포커스가 나가도 접지 않는다.
// placeholders: 보여 줄 예시. 고치는 중이면 적고 있는 글이다.
// canEdit: 새 파일을 올리거나 시트를 다시 고르는 동안에는 같은 예시를 두 곳에서 고치지 않게 false 로 넘긴다.
export default function SearchColumnsRow({
  columns,
  placeholders,
  edit,
  onConfirm,
  canEdit = true,
  disabled = false,
}) {
  const id = useId()
  const editButtonRef = useRef(null)

  const focusEditButton = () => requestAnimationFrame(() => editButtonRef.current?.focus())

  const handleConfirm = () => {
    onConfirm()
    focusEditButton()
  }

  const handleCancel = () => {
    edit.cancel()
    focusEditButton()
  }

  const handleKeyDown = (e) => {
    // 한글 조합 중의 Enter·Escape 는 글자를 확정·취소하는 키라 편집을 끝내지 않는다.
    if (e.nativeEvent?.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      handleConfirm()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      handleCancel()
    }
  }

  return (
    <div
      className={`csvDetail-summary__row csvDetail-summary__row--examples ${
        edit.isEditing ? 'csvDetail-summary__row--editingExamples' : ''
      }`}
    >
      <dt className='csvDetail-summary__label'>조회에 사용할 정보</dt>
      {edit.isEditing ? (
        <dd className='csvDetail-summary__value'>
          <div className='searchPlaceholder__panel csvDetail-summary__examplePanel'>
            <div className='searchPlaceholder__panelHead'>
              <span className='searchPlaceholder__panelTitle'>신청자의 조회 화면</span>
            </div>
            {columns.map((column, index) => {
              const value = getSearchPlaceholder(placeholders, column)
              return (
                <div key={column} className='csvDetail-summary__exampleField'>
                  <div className='csvDetail-summary__exampleLabel'>
                    <label htmlFor={`${id}-${index}`} className='searchPlaceholder__label'>
                      {column}
                    </label>
                    <PlaceholderCount value={value} />
                  </div>
                  <PlaceholderInput
                    id={`${id}-${index}`}
                    aria-label={`${column} 입력 예시`}
                    aria-describedby={`${id}-note`}
                    value={value}
                    onChange={(text) => edit.change(column, text)}
                    onKeyDown={handleKeyDown}
                    focusOnMount={index === 0}
                    disabled={disabled}
                  />
                </div>
              )
            })}
            {/* 커서가 있는 항목의 이름을 쓰면 다른 빈칸을 설명하는 말로 읽혀 마지막 항목의 이름으로 둔다. */}
            <p id={`${id}-note`} className='searchPlaceholder__note'>
              비워 둔 칸은 ‘{getUserFieldPlaceholder(columns.at(-1))}’처럼 보여요
            </p>
          </div>
          <div className='csvDetail-summary__titleActions csvDetail-summary__exampleActions'>
            <button
              type='button'
              className='csvDetail-summary__titleConfirm'
              onClick={handleConfirm}
              disabled={disabled}
            >
              확인
            </button>
            <button
              type='button'
              className='csvDetail-summary__titleCancel'
              onClick={handleCancel}
              disabled={disabled}
            >
              취소
            </button>
          </div>
        </dd>
      ) : (
        <dd className='csvDetail-summary__value'>
          <div className='csvDetail-summary__examples'>
            {columns.map((column) => {
              const value = getSearchPlaceholder(placeholders, column)
              return (
                <Fragment key={column}>
                  <span className='csvDetail-summary__chip'>{column}</span>
                  {value ? (
                    <span className='csvDetail-summary__exampleText'>
                      <span className='csvDetail-summary__exampleLead'>예시</span>
                      <span className='csvDetail-summary__exampleValue'>{value}</span>
                    </span>
                  ) : (
                    <span className='csvDetail-summary__exampleNone'>입력 예시 없음</span>
                  )}
                </Fragment>
              )
            })}
          </div>
          {canEdit && (
            <button
              type='button'
              ref={editButtonRef}
              className='searchPlaceholder__textButton csvDetail-summary__exampleEdit'
              onClick={edit.start}
              disabled={disabled}
            >
              <PencilIcon aria-hidden='true' />
              입력 예시 편집
            </button>
          )}
        </dd>
      )}
    </div>
  )
}
