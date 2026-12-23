import { useEffect, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import {
  changeSearchText,
  createSearchInput,
  endComposition,
  getPendingQuery,
  startComposition,
  syncSearchInput,
  toSearchQuery,
} from '../utils/memberSearchInput'

const SEARCH_DELAY_MS = 300

/**
 * 목록 검색칸의 상태를 맡는다. 주소의 검색어와 맞추고, 입력이 멈추면 찾는다.
 * @param q        주소의 검색어
 * @param onSearch 입력이 멈췄을 때 새 검색어를 받는다. 컴포넌트가 다시 그려져도 같은 함수여야 한다(useCallback)
 * @returns typedQuery 는 검색칸에 확정된 검색어(탭을 바꿀 때 쓴다), inputProps 는 ListTopbar 에 넘긴다
 */
export const useListSearch = (q, onSearch) => {
  const navigationType = useNavigationType()
  const { key: locationKey } = useLocation()

  const [input, setInput] = useState(() => createSearchInput({ q, locationKey }))
  const syncedInput = syncSearchInput(input, { q, locationKey, navigationType })
  if (syncedInput !== input) setInput(syncedInput)

  const pendingQuery = getPendingQuery(syncedInput)
  useEffect(() => {
    if (pendingQuery === null) return undefined
    const timer = window.setTimeout(() => onSearch(pendingQuery), SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [pendingQuery, onSearch])

  return {
    typedQuery: toSearchQuery(syncedInput.committed),
    inputProps: {
      value: syncedInput.text,
      onChange: (e) => {
        const { value } = e.target
        const { isComposing } = e.nativeEvent
        setInput((prev) => changeSearchText(prev, value, isComposing))
      },
      onCompositionStart: () => setInput(startComposition),
      onCompositionEnd: (e) => {
        const { value } = e.currentTarget
        setInput((prev) => endComposition(prev, value))
      },
    },
  }
}
