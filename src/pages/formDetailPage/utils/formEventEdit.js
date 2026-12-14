// FORM 상세정보 화면에서 수정할 수 없는 이벤트면 이유를, 수정할 수 있으면 null 을 돌려준다.
export const getFormBlockedReason = (event) => {
  if (event.eventType !== 'FORM') return 'Google Form으로 만든 페이지만 수정할 수 있습니다.'
  if (event.isActive !== true) return '종료된 페이지는 수정할 수 없습니다.'
  return null
}
