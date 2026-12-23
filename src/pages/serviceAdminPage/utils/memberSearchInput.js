// 목록(회원·조회 페이지) 검색칸의 상태 규칙. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
//
// q, locationKey  마지막으로 맞춘 주소의 검색어와 이동 기록의 키
// text            검색칸에 보이는 글자
// committed       한글 조합이 끝난 글자. 이것으로만 찾는다
export const SEARCH_MAX_LENGTH = 100

export const toSearchQuery = (value) => (value ?? '').trim().slice(0, SEARCH_MAX_LENGTH)

export const createSearchInput = ({ q, locationKey }) => ({
  q,
  locationKey,
  text: q,
  committed: q,
  isComposing: false,
})

/**
 * 주소가 바뀌었으면 검색칸을 맞춘다. 달라진 것이 없으면 받은 상태를 그대로 돌려준다.
 * 뒤로·앞으로(POP)는 기다리던 입력을 버리고 주소를 따른다. 버리지 않으면 되돌린 주소를 잠시 뒤 덮어쓴다.
 * 입력해서 바뀐 주소(REPLACE)면 그사이 더 친 글자를 지킨다.
 */
export const syncSearchInput = (input, { q, locationKey, navigationType }) => {
  if (input.q === q && input.locationKey === locationKey) return input
  const followsUrl = navigationType === 'POP' || (navigationType !== 'REPLACE' && input.q !== q)
  return followsUrl ? createSearchInput({ q, locationKey }) : { ...input, q, locationKey }
}

export const startComposition = (input) => ({ ...input, isComposing: true })

export const changeSearchText = (input, text, isComposing) => ({
  ...input,
  text,
  committed: isComposing ? input.committed : text,
  isComposing,
})

export const endComposition = (input, text) => changeSearchText(input, text, false)

// 입력이 멈춘 뒤 찾을 검색어. 조합하는 중이거나 이미 주소에 있는 검색어면 null 이다.
export const getPendingQuery = ({ q, committed, isComposing }) => {
  const next = toSearchQuery(committed)
  return isComposing || next === q ? null : next
}
