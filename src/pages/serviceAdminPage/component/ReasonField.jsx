import { useId } from 'react'
import { REASON_MAX_LENGTH } from '../utils/memberActionForm'

// 관리자 조치의 사유 칸. 관리자가 직접 쓰는 글이 작업 기록에 남으므로 개인정보를 적지 않게 안내한다.
export default function ReasonField({ value, onChange, placeholder, disabled, multiline = true }) {
  const inputId = useId()
  const hintId = useId()
  const Control = multiline ? 'textarea' : 'input'

  return (
    <div className='serviceAdminModal-field'>
      <label htmlFor={inputId} className='serviceAdminModal-field__label'>
        사유
      </label>
      <Control
        id={inputId}
        className='serviceAdminModal-field__control'
        placeholder={placeholder}
        maxLength={REASON_MAX_LENGTH}
        autoComplete='off'
        aria-describedby={hintId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
      <p id={hintId} className='serviceAdminModal-field__hint'>
        작업 기록에 남아요. 이름이나 연락처 같은 개인정보는 적지 마세요.
      </p>
    </div>
  )
}
