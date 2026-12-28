// 서버가 준 시각을 화면에 적을 글자로 바꾼다. 브라우저 전역에 기대지 않아 node --test 로 검사한다.

// 서버 시각은 시간대 없는 한국 시간이고 소수 초 자릿수가 일정하지 않다. Date 로 바꾸지 않고 적힌 숫자를 그대로 쓴다.
export const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}):\d{2}/

// 연도를 뺀 '12.23 14:20'. 읽을 수 없으면 null.
export const formatShortTime = (value) => {
  const match = DATE_TIME.exec(value ?? '')
  return match ? `${match[2]}.${match[3]} ${match[4]}` : null
}
