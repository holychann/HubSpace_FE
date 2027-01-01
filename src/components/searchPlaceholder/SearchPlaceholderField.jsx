import './SearchPlaceholder.css'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import PencilIcon from '../../assets/detail/detail-input.svg?react'
import RemoveIcon from '../../assets/detail/display-column-remove.svg?react'
import AddIcon from '../../assets/detail/placeholder-add.svg?react'
import { getUserFieldPlaceholder } from '../../pages/userResultPage/utils/UserFieldConfig'
import { listenForLeave } from '../../utils/leaveListener'
import PlaceholderCount from './PlaceholderCount'
import PlaceholderInput from './PlaceholderInput'

/**
 * 조회 항목 하나의 입력 예시. 추가 버튼을 누르면 신청자의 조회 화면을 닮은 판이 열리고, 다 적으면 칩으로 접힌다.
 * 만들기 화면과 명단을 다시 고르는 화면에서 항목을 고르는 칸 바로 아래에 둔다.
 * @param {string} column 조회 항목 이름
 * @param {string} value 적은 예시. 판이 열려 있는 동안에는 앞뒤 공백도 들어 있다
 * @param {(value: string) => void} onChange
 * @param {boolean} floats 넓은 화면에서 판을 아래 내용 위에 띄울지. 아니면 끼워 넣어 아래 내용을 민다
 */
export default function SearchPlaceholderField({
  column,
  value,
  onChange,
  floats = false,
  disabled = false,
}) {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)
  // 추가 버튼이나 칩의 고치기 버튼. 둘 중 하나만 있다.
  const openButtonRef = useRef(null)
  if (disabled && isOpen) setIsOpen(false)

  const close = () => {
    const trimmed = value.trim()
    if (trimmed !== value) onChange(trimmed)
    setIsOpen(false)
  }

  // 판이 사라지며 초점을 잃으므로 같은 자리에 나타난 버튼으로 옮긴다.
  const closeAndFocusButton = () => {
    flushSync(close)
    openButtonRef.current?.focus()
  }

  const handleLeave = useEffectEvent(close)
  useEffect(() => {
    if (!isOpen) return undefined
    return listenForLeave({
      doc: document,
      getContainer: () => containerRef.current,
      onLeave: () => handleLeave(),
    })
  }, [isOpen])

  const handleKeyDown = (e) => {
    // 한글 조합 중의 Enter·Escape 는 글자를 확정·취소하는 키라 판을 접지 않는다.
    if (e.nativeEvent?.isComposing) return
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    e.preventDefault()
    closeAndFocusButton()
  }

  const handleRemove = () => {
    flushSync(() => onChange(''))
    openButtonRef.current?.focus()
  }

  let content
  if (isOpen) {
    content = (
      // 빈 곳을 눌러도 판이 닫히지 않고 입력칸에서 이어 적게 한다.
      <div
        className='searchPlaceholder__panel'
        onMouseDown={(e) => {
          if (e.target.tagName !== 'INPUT') e.preventDefault()
        }}
        onClick={(e) => e.currentTarget.querySelector('input').focus()}
      >
        <div className='searchPlaceholder__panelHead'>
          <span className='searchPlaceholder__panelTitle'>신청자의 조회 화면</span>
          <PlaceholderCount value={value} />
        </div>
        <label htmlFor={`${id}-input`} className='searchPlaceholder__label'>
          {column}
        </label>
        <PlaceholderInput
          id={`${id}-input`}
          aria-label={`${column} 입력 예시`}
          aria-describedby={`${id}-note`}
          value={value}
          onChange={onChange}
          onKeyDown={handleKeyDown}
          focusOnMount
        />
        <p id={`${id}-note`} className='searchPlaceholder__note'>
          <span>비워 두면 ‘</span>
          <span className='searchPlaceholder__noteText'>{getUserFieldPlaceholder(column)}</span>
          <span>’가 보여요</span>
        </p>
      </div>
    )
  } else if (value.trim()) {
    content = (
      <div className={`searchPlaceholder__chip ${disabled ? 'searchPlaceholder__chip--disabled' : ''}`}>
        <button
          type='button'
          ref={openButtonRef}
          className='searchPlaceholder__edit'
          onClick={() => setIsOpen(true)}
          disabled={disabled}
          aria-label={`${column} 입력 예시 고치기`}
          aria-describedby={`${id}-value`}
        >
          <span className='searchPlaceholder__lead'>예시</span>
          <span id={`${id}-value`} className='searchPlaceholder__value'>
            {value}
          </span>
          <span className='searchPlaceholder__pencil'>
            <PencilIcon aria-hidden='true' />
          </span>
        </button>
        <button
          type='button'
          className='searchPlaceholder__remove'
          onClick={handleRemove}
          disabled={disabled}
          aria-label={`${column} 입력 예시 지우기`}
        >
          <RemoveIcon aria-hidden='true' />
        </button>
      </div>
    )
  } else {
    content = (
      <button
        type='button'
        ref={openButtonRef}
        className='searchPlaceholder__textButton'
        onClick={() => setIsOpen(true)}
        disabled={disabled}
        aria-label={`${column} 입력 예시 추가`}
      >
        <AddIcon aria-hidden='true' />
        입력 예시 추가
      </button>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`searchPlaceholder ${floats ? 'searchPlaceholder--floating' : ''}`}
    >
      {content}
    </div>
  )
}
