import { useEffect, useEffectEvent, useId, useRef } from 'react'
import { flushSync } from 'react-dom'
import PencilIcon from '../../../assets/detail/detail-input.svg?react'
import { listenForLeave } from '../../../utils/leaveListener'

/**
 * '현재 설정' 카드의 고칠 수 있는 글. 글을 누르면 같은 자리에 옅은 바탕만 깔리고 바로 적는다.
 * 페이지 이름(EventTitleRow)과 입력 예시(SearchColumnsRow)가 함께 쓴다. 스타일은 CsvDetailPage.css 에 있다.
 * 편집 상태는 저장 가능 여부를 계산하는 화면이 갖고, 여기서는 끝내는 방법과 포커스만 맡는다.
 * 확인 버튼이 없어 Enter, Tab, 바깥 누르기는 적은 글을 남기고 끝내고, Escape 는 되돌린다.
 * @param {string} text 보여 줄 글. 비었으면 emptyText 를 연필 없이 보여 준다
 * @param {string} editLabel 글을 누르는 버튼의 이름
 * @param {string} className 글의 모양과 고치는 칸의 폭
 * @param {React.ReactNode} children 고치는 동안의 입력칸. 나타나면서 포커스를 받아야 한다
 */
export default function InlineEdit({
  text,
  emptyText = '',
  editLabel,
  className,
  isEditing,
  onStart,
  onConfirm,
  onCancel,
  disabled = false,
  children,
}) {
  const id = useId()
  const fieldRef = useRef(null)
  const buttonRef = useRef(null)

  const handleLeave = useEffectEvent(onConfirm)
  useEffect(() => {
    if (!isEditing) return undefined
    return listenForLeave({
      doc: document,
      getContainer: () => fieldRef.current,
      onLeave: () => handleLeave(),
    })
  }, [isEditing])

  // 입력칸이 사라지며 포커스를 잃으므로 같은 자리에 나타난 버튼으로 옮긴다.
  const finishAndFocusButton = (finish) => {
    flushSync(finish)
    buttonRef.current?.focus()
  }

  const handleKeyDown = (e) => {
    // 한글 조합 중의 Enter·Escape 는 글자를 확정·취소하는 키라 편집을 끝내지 않는다.
    if (e.nativeEvent?.isComposing) return
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    e.preventDefault()
    finishAndFocusButton(e.key === 'Enter' ? onConfirm : onCancel)
  }

  if (isEditing) {
    return (
      // 글자 수처럼 입력칸이 아닌 곳을 눌러도 이어 적게 한다.
      <div
        ref={fieldRef}
        className={`csvDetail-inlineEdit csvDetail-inlineEdit--editing ${className}`}
        onKeyDown={handleKeyDown}
        onMouseDown={(e) => {
          if (e.target.tagName !== 'INPUT') e.preventDefault()
        }}
      >
        {children}
      </div>
    )
  }

  return (
    <button
      type='button'
      ref={buttonRef}
      className={`csvDetail-inlineEdit ${text ? '' : 'csvDetail-inlineEdit--empty'} ${className}`}
      onClick={onStart}
      disabled={disabled}
      aria-label={editLabel}
      aria-describedby={text ? `${id}-text` : undefined}
    >
      <span id={`${id}-text`} className='csvDetail-inlineEdit__text'>
        {text || emptyText}
      </span>
      {text && <PencilIcon aria-hidden='true' />}
    </button>
  )
}
