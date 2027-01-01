import './SearchPlaceholder.css'
import { useLayoutEffect, useRef } from 'react'
import { fitSearchPlaceholder } from '../../utils/searchPlaceholders'

// 입력 예시를 적는 칸. 20자를 넘는 글과 저장할 수 없는 문자는 넣는 자리에서 다듬는다.
// focusOnMount: 나타나면서 바로 적을 수 있게 초점을 받는다. 커서는 글 끝에 둔다.
export default function PlaceholderInput({
  value,
  onChange,
  focusOnMount = false,
  className = 'searchPlaceholder__input',
  placeholder = '예시를 적어 주세요',
  ...inputProps
}) {
  const inputRef = useRef(null)

  useLayoutEffect(() => {
    if (!focusOnMount) return
    const input = inputRef.current
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }, [focusOnMount])

  const commit = (input) => {
    const next = fitSearchPlaceholder(input.value, input.selectionStart ?? input.value.length)
    // 다듬은 글을 칸에 직접 넣는다. 상태로만 넘기면 React 가 값을 바꾸면서 커서가 글 끝으로 간다.
    if (next.value !== input.value) {
      input.value = next.value
      input.setSelectionRange(next.caret, next.caret)
    }
    onChange(next.value)
  }

  const handleChange = (e) => {
    // 한글 조합 중에 다듬으면 마지막 글자가 깨진다. 조합이 끝나면 onCompositionEnd 가 다듬는다.
    if (e.nativeEvent?.isComposing) onChange(e.target.value)
    else commit(e.target)
  }

  return (
    <input
      {...inputProps}
      ref={inputRef}
      type='text'
      className={className}
      placeholder={placeholder}
      autoComplete='off'
      value={value}
      onChange={handleChange}
      onCompositionEnd={(e) => commit(e.target)}
    />
  )
}
