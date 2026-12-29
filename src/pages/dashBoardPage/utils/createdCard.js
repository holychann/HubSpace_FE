/**
 * 방금 만든 페이지의 카드인지 본다.
 * @param event 목록의 페이지. id 는 문자열이다
 * @param created 만들기 화면이 넘긴 값. 폼은 { formUrl, searchColumns }, 시트는 { eventId }, 없으면 null
 */
export const isCreatedCard = (event, created) => {
  if (created?.formUrl) return event.formUrl === created.formUrl
  if (!created?.eventId) return false
  // 생성 응답의 eventId 는 JS 숫자로 다 담기지 않아 끝자리가 바뀌어 있다. 목록의 id 도 숫자로 바꾸면 똑같이 바뀐다.
  // 로컬 미리보기의 ID 는 숫자가 아니라 그대로 비교한다.
  return event.id === created.eventId || Number(event.id) === created.eventId
}
