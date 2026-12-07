// 이벤트 생성 로딩 애니메이션의 구간. Jitter 파일 "이벤트 생성 로딩 (초안)"의 타임라인 그룹
// ① 시작, ② 기다리는 동안 반복, ③ 완성과 같은 시간이다. 반복 구간은 처음과 끝 장면이 같아 이어 붙여도 끊기지 않는다.
export const CREATE_LOADING_SEGMENTS_MS = {
  intro: [0, 1000],
  loop: [1000, 2200],
  outro: [2200, 3200],
}

// 응답이 온 뒤 이 시간 안에 완성 장면이 끝나지 않으면(파일이 안 오거나 재생이 멈춤) 막을 닫고 넘어간다.
// 정상이면 반복 구간을 마저 끝내고 완성 구간을 보여도 2.2초라서 그보다 넉넉히 둔다.
export const CREATE_LOADING_FINISH_DEADLINE_MS = 4000

// lottie-web 의 playSegments 는 프레임 단위라서 파일의 fr(초당 프레임)로 바꾼다.
export function toFrameSegment([startMs, endMs], frameRate) {
  return [Math.round((startMs * frameRate) / 1000), Math.round((endMs * frameRate) / 1000)]
}

// 한 구간이 끝났을 때 다음에 재생할 구간. 응답이 오기 전에는 반복하고, 오면 완성 구간을 한 번 보여주고 끝낸다.
export function getNextSegment(finished, isCreated) {
  if (finished === 'outro') return null
  return isCreated ? 'outro' : 'loop'
}
