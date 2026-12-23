import { toast } from 'sonner'
import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'

// 상세 화면 정보 영역의 한 줄
export function InfoRow({ label, children }) {
  return (
    <div className='serviceAdminDetail-info__row'>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// name 은 조사까지 붙인 이름이다('이메일을').
export function CopyButton({ text, label, name }) {
  const handleClick = () => {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`${name} 복사했어요.`))
      .catch(() => toast.error(`${name} 복사하지 못했어요.`))
  }

  return (
    <button type='button' className='serviceAdminDetail-copy' aria-label={label} onClick={handleClick}>
      <ServiceAdminIcon name='copy' size={14} />
    </button>
  )
}
