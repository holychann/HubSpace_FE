import { useNavigate } from 'react-router-dom'

// 어디를 눌러도 상세로 가는 표의 행. 안의 링크는 제 할 일을 하게 두고, 글자를 끌어서 고르는 중이면 옮기지 않는다.
// 키보드와 화면 낭독기는 행 안의 이름 링크를 쓴다.
export default function ServiceAdminLinkRow({ to, state, className = '', children }) {
  const navigate = useNavigate()

  const handleClick = (e) => {
    if (e.target.closest('a') || window.getSelection()?.toString()) return
    navigate(to, { state })
  }

  return (
    <tr className={`serviceAdmin-table__linkRow ${className}`} onClick={handleClick}>
      {children}
    </tr>
  )
}
