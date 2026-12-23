import './PageSyncButton.css'

const IDLE_LABEL = '지금 동기화'
const SYNCING_LABEL = '동기화 중...'

/**
 * 지금 동기화 버튼. 목록의 행, 상세의 안내와 조치 자리에서 함께 쓴다.
 * 누른 버튼에 있던 포커스가 사라지지 않게 disabled 대신 aria-disabled 로 막는다.
 * 보이지 않는 문구를 겹쳐 두어, 문구가 바뀌어도 버튼의 폭이 그대로이고 옆 버튼이 움직이지 않는다.
 * @param isBlocked 동기화 중이 아니어도 누를 수 없는지(조치 뒤 화면을 새로 읽는 동안)
 */
export default function PageSyncButton({ isSyncing, isBlocked, onSync, describedBy }) {
  const isDisabled = isSyncing || isBlocked

  const handleClick = (e) => {
    // 목록에서는 행 어디를 눌러도 상세로 가므로 버튼을 누른 것이 행까지 가지 않게 한다.
    e.stopPropagation()
    if (!isDisabled) onSync()
  }

  return (
    <button
      type='button'
      className='serviceAdmin-button pageSyncButton'
      aria-disabled={isDisabled}
      aria-describedby={describedBy}
      onClick={handleClick}
    >
      <span className='pageSyncButton-labels'>
        <span aria-live='polite'>{isSyncing ? SYNCING_LABEL : IDLE_LABEL}</span>
        <span className='pageSyncButton-reserve' aria-hidden='true'>
          {isSyncing ? IDLE_LABEL : SYNCING_LABEL}
        </span>
      </span>
    </button>
  )
}
