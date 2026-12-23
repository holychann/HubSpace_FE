import { formatCount } from '../../pages/serviceAdminPage/utils/serviceAdminFormat'

// 목록 위의 필터 탭. tabs 는 { value, label, count } 배열이고, 개수를 아직 모르면(undefined) 글자만 둔다.
export default function ServiceAdminTabs({ label, tabs, value, onChange }) {
  return (
    <div className='serviceAdmin-tabs' role='group' aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type='button'
          className='serviceAdmin-tabs__tab'
          aria-pressed={tab.value === value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined && <span className='serviceAdmin-tabs__count'>{formatCount(tab.count)}</span>}
        </button>
      ))}
    </div>
  )
}
