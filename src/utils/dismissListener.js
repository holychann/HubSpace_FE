// 열린 목록을 바깥 누르기와 Escape 로 닫기 위한 이벤트 연결. document 를 주입받아 node --test 로 검사한다.
// 바깥 누르기는 pointerdown 으로 본다. iOS Safari 는 누를 수 없는 빈 곳을 탭하면 mousedown·click 을 보내지 않는다.

/**
 * @param doc           이벤트를 들을 document
 * @param getContainer  목록과 토글 버튼을 감싼 요소. 이 안을 누르면 닫지 않는다
 * @param onDismiss     닫을 때 { returnFocus } 와 함께 부른다. 포커스를 토글 버튼으로 돌려놓아도 되면 true 다
 * @returns 연결을 푸는 함수
 */
export const listenForDismiss = ({ doc, getContainer, onDismiss }) => {
  const isInside = (element) => Boolean(getContainer()?.contains(element))

  // 바깥을 눌렀을 때는 누른 곳이 포커스를 받도록 돌려놓지 않는다.
  const handlePointerDown = (event) => {
    if (!isInside(event.target)) onDismiss({ returnFocus: false })
  }
  // 목록을 연 채 Tab 으로 바깥에 나가 있으면 그 자리의 포커스를 빼앗지 않는다.
  const handleKeyDown = (event) => {
    if (event.key === 'Escape') onDismiss({ returnFocus: isInside(doc.activeElement) })
  }

  doc.addEventListener('pointerdown', handlePointerDown)
  doc.addEventListener('keydown', handleKeyDown)
  return () => {
    doc.removeEventListener('pointerdown', handlePointerDown)
    doc.removeEventListener('keydown', handleKeyDown)
  }
}
