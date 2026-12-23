import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import { copyText } from './copyText'

// 상세 화면 정보 영역의 한 줄
export function InfoRow({ label, children }) {
  return (
    <div className='serviceAdminDetail-info__row'>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// name 은 copyText 에 넘기는, 조사까지 붙인 이름이다('이메일을').
export function CopyButton({ text, label, name }) {
  return (
    <button
      type='button'
      className='serviceAdminDetail-copy'
      aria-label={label}
      onClick={() => copyText(text, name)}
    >
      <ServiceAdminIcon name='copy' size={14} />
    </button>
  )
}
