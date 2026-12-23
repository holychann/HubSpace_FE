import { useLayoutEffect, useRef } from 'react'
import { formatCount } from '../../pages/serviceAdminPage/utils/serviceAdminFormat'

// 목록 위의 필터 탭. tabs 는 { value, label, count } 배열이고, 개수를 아직 모르면(undefined) 글자만 둔다.
export default function ServiceAdminTabs({ label, tabs, value, onChange }) {
  const listRef = useRef(null)
  const hasCounts = tabs.some((tab) => tab.count !== undefined)

  // 좁은 폰에서는 탭이 옆으로 넘친다. 뒤로 가기로 돌아왔을 때도 고른 탭이 보이게 가운데로 옮긴다.
  // 개수가 들어오면 탭이 넓어져 다시 밀리므로 그때 한 번 더 맞춘다. scrollIntoView 는 본문 스크롤까지 움직여 쓰지 않는다.
  useLayoutEffect(() => {
    const list = listRef.current
    const tab = list.querySelector("[aria-pressed='true']")
    if (!tab) return
    const listRect = list.getBoundingClientRect()
    const tabRect = tab.getBoundingClientRect()
    list.scrollLeft += tabRect.left + tabRect.width / 2 - (listRect.left + listRect.width / 2)
  }, [value, hasCounts])

  return (
    <div ref={listRef} className='serviceAdmin-tabs' role='group' aria-label={label}>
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
