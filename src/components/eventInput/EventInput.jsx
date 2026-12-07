import { Icon } from '../icon/Icon'
import './EventInput.css'

export default function EventInput({
  value,
  onChange,
  placeholder = '이벤트 이름을 입력하세요.',
  title = '이벤트 이름',
  info,
}) {
  return (
    <div className='eventInput'>
      <div className='eventInput-title'>{title}</div>
      {info && <div className='eventInput-info'>{info}</div>}
      <div className='eventInput-input'>
        <input
          className='eventInput-input-input'
          placeholder={placeholder}
          value={value}
          onChange={onChange}
        />
        <Icon name='detail-input' height={12} className='eventInput-input-icon' />
      </div>
    </div>
  )
}
