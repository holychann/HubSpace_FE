import { MAX_SEARCH_PLACEHOLDER_LENGTH } from '../../utils/searchPlaceholders'

// 적은 글자 수. 글자마다 읽히지 않게 aria-live 를 달지 않는다.
// 한글을 조합하는 동안에는 20자를 넘기도 하지만 조합이 끝나면 빠질 글자라 세지 않는다.
export default function PlaceholderCount({ value }) {
  const isFull = value.length >= MAX_SEARCH_PLACEHOLDER_LENGTH
  return (
    <span className={`searchPlaceholder__count ${isFull ? 'searchPlaceholder__count--full' : ''}`}>
      {isFull ? MAX_SEARCH_PLACEHOLDER_LENGTH : value.length}/{MAX_SEARCH_PLACEHOLDER_LENGTH}
    </span>
  )
}
