import { useEffect, useRef } from 'react'
import { Icon } from '../../../components/icon/Icon'

// '현재 설정' 카드의 페이지 이름 행. 연필을 누르면 그 자리에서 이름을 고친다. FILE·FORM 상세정보 화면이 함께 쓴다.
// 편집 상태는 저장 가능 여부를 계산하는 화면이 갖고, 여기서는 포커스와 키보드(Enter 확인, Escape 취소)만 맡는다.
// 스타일은 CsvDetailPage.css 에 있다.
export default function EventTitleRow({
  title,
  isEditing,
  input,
  onInputChange,
  onStart,
  onConfirm,
  onCancel,
  disabled = false,
}) {
  const inputRef = useRef(null)
  const editButtonRef = useRef(null)

  useEffect(() => {
    if (isEditing) inputRef.current?.focus()
  }, [isEditing])

  const focusEditButton = () => requestAnimationFrame(() => editButtonRef.current?.focus())

  const handleConfirm = () => {
    if (!input.trim()) return
    onConfirm()
    focusEditButton()
  }

  const handleCancel = () => {
    onCancel()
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
    <div className='csvDetail-summary__row'>
      <dt className='csvDetail-summary__label'>페이지 이름</dt>
      {isEditing ? (
        <dd className='csvDetail-summary__value csvDetail-summary__value--editing'>
          <input
            ref={inputRef}
            type='text'
            className='csvDetail-summary__titleInput'
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='페이지 이름을 입력하세요.'
            aria-label='페이지 이름'
            disabled={disabled}
          />
          <div className='csvDetail-summary__titleActions'>
            <button
              type='button'
              className='csvDetail-summary__titleConfirm'
              onClick={handleConfirm}
              disabled={disabled || input.trim().length === 0}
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
        <dd className='csvDetail-summary__value csvDetail-summary__value--title'>
          <span className='csvDetail-summary__titleText'>{title}</span>
          <button
            ref={editButtonRef}
            type='button'
            className='csvDetail-summary__editBtn'
            onClick={onStart}
            disabled={disabled}
            aria-label='페이지 이름 편집'
            title='이름 편집'
          >
            <Icon name='detail-input' height={13} />
          </button>
        </dd>
      )}
    </div>
  )
}
