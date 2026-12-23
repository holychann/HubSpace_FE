import { formatRange } from '../../pages/serviceAdminPage/utils/serviceAdminFormat'
import ServiceAdminIcon from './ServiceAdminIcon'

// 목록 아래의 '42명 중 1–20'과 이전·다음. data 는 서버의 목록 응답이고, onChange 에는 1부터 센 페이지를 넘긴다.
export default function ServiceAdminPagination({ data, unit, onChange }) {
  const page = data.page + 1

  const move = (e, next) => {
    // 새 페이지를 첫 행부터 보게 한다.
    e.currentTarget.closest('.serviceAdmin-main').scrollTo({ top: 0 })
    onChange(next)
  }

  return (
    <div className='serviceAdmin-pagination'>
      <span className='serviceAdmin-pagination__range'>{formatRange(data, unit)}</span>
      <div className='serviceAdmin-pagination__buttons'>
        <button
          type='button'
          className='serviceAdmin-pagination__button'
          aria-label='이전 페이지'
          disabled={page <= 1}
          onClick={(e) => move(e, page - 1)}
        >
          <ServiceAdminIcon name='chevron-left' />
        </button>
        <button
          type='button'
          className='serviceAdmin-pagination__button'
          aria-label='다음 페이지'
          disabled={page >= data.totalPages}
          onClick={(e) => move(e, page + 1)}
        >
          <ServiceAdminIcon name='chevron-right' />
        </button>
      </div>
    </div>
  )
}
