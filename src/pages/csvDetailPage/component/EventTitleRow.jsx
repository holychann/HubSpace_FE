import { useLayoutEffect, useRef } from 'react'
import InlineEdit from './InlineEdit'

// '현재 설정' 카드의 페이지 이름 행. 이름을 누르면 그 자리에서 고친다. FILE·SHEET·FORM 상세정보 화면이 함께 쓴다.
// 편집 상태는 저장 가능 여부를 계산하는 화면이 갖는다.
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
  return (
    <div className='csvDetail-summary__row'>
      <dt className='csvDetail-summary__label'>페이지 이름</dt>
      <dd className='csvDetail-summary__value csvDetail-summary__value--title'>
        <InlineEdit
          text={title}
          editLabel='페이지 이름 편집'
          className='csvDetail-inlineEdit--title'
          isEditing={isEditing}
          onStart={onStart}
          // 빈 이름은 저장할 수 없어, 비운 채 끝내면 고치기 전의 이름으로 되돌린다.
          onConfirm={input.trim() ? onConfirm : onCancel}
          onCancel={onCancel}
          disabled={disabled}
        >
          <TitleInput value={input} onChange={onInputChange} disabled={disabled} />
        </InlineEdit>
      </dd>
    </div>
  )
}

// 나타나면서 포커스를 받고, 커서는 이름 끝에 둔다.
function TitleInput({ value, onChange, disabled }) {
  const inputRef = useRef(null)

  useLayoutEffect(() => {
    const input = inputRef.current
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }, [])

  return (
    <input
      ref={inputRef}
      type='text'
      className='csvDetail-inlineEdit__input'
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder='페이지 이름을 입력하세요.'
      aria-label='페이지 이름'
      autoComplete='off'
      disabled={disabled}
    />
  )
}
