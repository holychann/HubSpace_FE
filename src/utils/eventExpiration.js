// 페이지의 자동 종료 예정일(activeUntil) 표시. 서버는 시간대 없는 'YYYY-MM-DDTHH:mm:ss'(소수 초 포함 가능)를 보낸다.
// new Date 로 읽으면 시각 없는 'YYYY-MM-DD' 가 UTC 로 해석되어 시간대에 따라 하루 밀릴 수 있어, 날짜 부분을 직접 나눈다.

// 종료까지 남은 날이 이 값 이하이면 날짜를 강조한다.
const EXPIRING_SOON_DAYS = 7

const DAY_MS = 86_400_000
const DATE_PART = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/
const TIME_PART = /[T ](\d{2}):(\d{2})(?::(\d{2}))?/

// 적힌 날짜의 0시(기기 시간대). 문자열이 아니거나 날짜 형식이 아니면 null.
export function parseLocalDate(value) {
  const match = typeof value === 'string' ? value.match(DATE_PART) : null
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  // 달력에 없는 날(2월 31일 등)은 Date 가 다음 달로 넘기므로, 되읽은 값이 같을 때만 날짜로 본다.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

// 날짜만 남긴 일 번호. 서머타임으로 하루 길이가 달라져도 날짜 차이가 정수로 나온다.
const toDayNumber = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS

// 오늘부터 그 날짜까지 남은 일수. 시각은 보지 않아 당일은 0, 지났으면 음수다. 날짜를 읽을 수 없으면 null.
export function getRemainingDays(value, now = new Date()) {
  const date = parseLocalDate(value)
  if (!date) return null
  return toDayNumber(date) - toDayNumber(now)
}

// 자동 종료 예정일의 표시 정보. 예정일이 없거나(예전에 만든 페이지) 읽을 수 없으면 null 이고, 화면은 그 항목을 숨긴다.
// 종료 처리는 1시간마다 돌아 예정 시각을 막 넘긴 페이지가 잠시 진행 중으로 남는다. 그때도 날짜를 그대로 보여주고 강조한다.
export function getExpiration(activeUntil, now = new Date()) {
  const date = parseLocalDate(activeUntil)
  if (!date) return null

  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return {
    date: `${date.getFullYear()}.${month}.${day}`,
    isSoon: getRemainingDays(activeUntil, now) <= EXPIRING_SOON_DAYS,
  }
}

// 자동 종료 예정 시각이 아직 남았는지. 직접 종료한 페이지는 이때까지만 복구할 수 있어, 서버의 복구 판정처럼
// 날짜가 아니라 시각까지 비교한다. 시각이 없으면 그날 0시로 보고, 날짜를 읽을 수 없으면 false.
export function isBeforeActiveUntil(activeUntil, now = new Date()) {
  const deadline = parseLocalDate(activeUntil)
  if (!deadline) return false

  const time = activeUntil.match(TIME_PART)
  if (time) deadline.setHours(Number(time[1]), Number(time[2]), Number(time[3] ?? 0))
  return now < deadline
}

// 종료·복구 확인 모달과 종료 목록 메뉴에 넣는 날짜 'M월 D일'. 읽을 수 없으면 null.
// 확인 모달의 자동 종료일은 길어야 만든 지 30일 뒤라, 해가 바뀌어도 헷갈리지 않아 연도를 붙이지 않는다.
export function formatMonthDay(value) {
  const date = parseLocalDate(value)
  return date ? `${date.getMonth() + 1}월 ${date.getDate()}일` : null
}
