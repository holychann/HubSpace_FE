import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import { SEARCH_MAX_LENGTH } from '../utils/memberSearchInput'
import { formatCount } from '../utils/serviceAdminFormat'

// 목록의 맨 윗줄. total 을 아직 모르면(undefined) 개수 자리를 비워 둔다. inputProps 는 useListSearch 가 준다.
export default function ListTopbar({ title, total, unit, searchLabel, inputProps }) {
  return (
    <div className='serviceAdmin-topbar serviceAdmin-topbar--search'>
      <h1 className='serviceAdmin-topbar__title'>{title}</h1>
      <span className='serviceAdmin-topbar__note serviceAdmin-topbar__total'>
        {total !== undefined && `${formatCount(total)}${unit}`}
      </span>
      <div className='serviceAdmin-search'>
        <ServiceAdminIcon name='search' />
        <input
          type='search'
          className='serviceAdmin-search__input'
          placeholder={searchLabel}
          aria-label={searchLabel}
          maxLength={SEARCH_MAX_LENGTH}
          autoComplete='off'
          spellCheck={false}
          {...inputProps}
        />
      </div>
    </div>
  )
}
