// 채팅 목록이 보이는 창의 높이 범위. 가장 클 때 대화 다섯 줄과 다음 줄 머리가 보이고, 가장 작을 때도 두 줄은 다 보인다.
const CHAT_VIEWPORT_MAX = 392
const CHAT_VIEWPORT_MIN = 204

// 구간을 화면에 고정할 때 쓸 목록 창 높이. 가장 작게 줄여도 구간이 화면에 들어가지 않으면 null 이다.
// available: 헤더와 여유를 뺀 화면 높이, rest: 목록 창을 뺀 구간의 나머지 높이
export function fitChatViewport(available, rest) {
  const height = Math.min(Math.max(available - rest, CHAT_VIEWPORT_MIN), CHAT_VIEWPORT_MAX)

  return rest + height <= available ? height : null
}

// 화면을 고정할 때 구간이 첫 화면 아래쪽에 겹쳐 올라가는 높이. 겹친 만큼 구간 내용 위 빈 곳에 첫 화면의 궤도 그림이 보인다.
// 궤도 그림과 구간 내용 사이에 HERO_PEEK_GAP 을 남기고, 화면이 높아도 HERO_PEEK_MAX 까지만 겹친다.
const HERO_PEEK_MAX = 160
const HERO_PEEK_GAP = 80

// stage: 헤더를 뺀 화면 높이, content: 구간 내용(문구와 채팅 창)의 높이
export function fitHeroPeek(stage, content) {
  // 내용은 화면 가운데에 놓이므로 위 빈 높이는 남는 높이의 절반이다.
  const space = (stage - content) / 2

  return Math.min(Math.max(Math.floor(space - HERO_PEEK_GAP), 0), HERO_PEEK_MAX)
}
