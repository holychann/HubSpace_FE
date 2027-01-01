import { Fragment } from 'react'
import PlaceholderCount from '../../../components/searchPlaceholder/PlaceholderCount'
import PlaceholderInput from '../../../components/searchPlaceholder/PlaceholderInput'
import { getSearchPlaceholder } from '../../../utils/searchPlaceholders'
import { getUserFieldPlaceholder } from '../../userResultPage/utils/UserFieldConfig'
import InlineEdit from './InlineEdit'

// 20자에서 멈추는 것이 갑작스럽지 않게 이만큼 적으면 글자 수를 보여 준다.
const COUNT_VISIBLE_LENGTH = 15

// '현재 설정' 카드의 조회 항목과 입력 예시 행. 예시를 누르면 그 항목의 예시만 그 자리에서 고친다.
// FILE·SHEET·FORM 상세정보 화면이 함께 쓴다. 편집 상태(usePlaceholderEdit)는 저장 가능 여부를 계산하는 화면이 갖는다.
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
  return (
    <div className='csvDetail-summary__row csvDetail-summary__row--examples'>
      <dt className='csvDetail-summary__label'>조회에 사용할 정보</dt>
      <dd className='csvDetail-summary__value csvDetail-summary__examples'>
        {columns.map((column) => {
          const value = getSearchPlaceholder(placeholders, column)
          return (
            <Fragment key={column}>
              <span className='csvDetail-summary__chip'>{column}</span>
              {canEdit ? (
                <InlineEdit
                  text={value}
                  emptyText='입력 예시 추가'
                  editLabel={`${column} 입력 예시 ${value ? '고치기' : '추가'}`}
                  className='csvDetail-inlineEdit--example'
                  isEditing={edit.editingColumn === column}
                  onStart={() => edit.start(column)}
                  onConfirm={onConfirm}
                  onCancel={edit.cancel}
                  disabled={disabled}
                >
                  <PlaceholderInput
                    className='csvDetail-inlineEdit__input'
                    placeholder={getUserFieldPlaceholder(column)}
                    aria-label={`${column} 입력 예시`}
                    value={value}
                    onChange={(text) => edit.change(column, text)}
                    disabled={disabled}
                    focusOnMount
                  />
                  {value.length >= COUNT_VISIBLE_LENGTH && <PlaceholderCount value={value} />}
                </InlineEdit>
              ) : (
                <span
                  className={`csvDetail-summary__exampleText ${value ? '' : 'csvDetail-summary__exampleText--none'}`}
                >
                  {value || '입력 예시 없음'}
                </span>
              )}
            </Fragment>
          )
        })}
      </dd>
    </div>
  )
}
