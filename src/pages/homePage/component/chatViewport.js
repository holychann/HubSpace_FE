// 채팅 목록이 보이는 창의 높이 범위. 가장 클 때 대화 다섯 줄과 다음 줄 머리가 보이고, 가장 작을 때도 두 줄은 다 보인다.
const CHAT_VIEWPORT_MAX = 392
const CHAT_VIEWPORT_MIN = 204

// 구간을 화면에 고정할 때 쓸 목록 창 높이. 가장 작게 줄여도 구간이 화면에 들어가지 않으면 null 이다.
// available: 헤더와 여유를 뺀 화면 높이, rest: 목록 창을 뺀 구간의 나머지 높이
export function fitChatViewport(available, rest) {
  const height = Math.min(Math.max(available - rest, CHAT_VIEWPORT_MIN), CHAT_VIEWPORT_MAX)

  return rest + height <= available ? height : null
}
