import { formatCount } from '../utils/serviceAdminFormat'

// 넓은 표의 개수 칸. 0 은 흐리게 보여 값이 있는 행이 눈에 띄게 한다.
export default function CountCell({ value }) {
  return (
    <td
      className={`serviceAdmin-table__number serviceAdmin-table__wideOnly${value ? '' : ' serviceAdmin-table__muted'}`}
    >
      {formatCount(value)}
    </td>
  )
}
