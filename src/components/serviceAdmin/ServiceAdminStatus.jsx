// 점과 글자로 보여 주는 상태. tone 은 'danger' | 'issue' | 'live' | 'closed' 이고, 없으면 점 없이 글자만 둔다.
export default function ServiceAdminStatus({ tone, children }) {
  return (
    <span className={`serviceAdmin-status${tone ? ` serviceAdmin-status--${tone}` : ''}`}>
      {tone && <span className='serviceAdmin-status__dot' aria-hidden='true' />}
      {children}
    </span>
  )
}
