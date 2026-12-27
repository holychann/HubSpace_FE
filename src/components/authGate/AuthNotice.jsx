import { useState, useSyncExternalStore } from 'react'
import { authRefresher, handleAuthFailure, recoverAuthSession } from '../../apis/ApiClient'
import './AuthNotice.css'

const COPY = {
  unavailable: { title: '로그인 상태를 확인하지 못했습니다.', guide: '인터넷 연결을 확인해주세요.' },
  maintenance: { title: '서비스 점검 중입니다.', guide: '잠시 후 다시 시도해주세요.' },
}

// 로그인이 필요한 화면을 열어 둔 채 토큰 갱신에 실패하면 뜨는 띠. 보던 화면과 세션은 그대로 두고, 복구되면 스스로 사라진다.
// 화면에 들어올 때 실패하면 화면을 열지 않은 상태라 AuthGate 가 전체 화면 안내를 대신 띄운다.
// 본문을 가리지 않고 띠 높이만큼 내리도록 화면 틀(AdminLayout·ServiceAdminLayout)이 자기 자리에 둔다.
export default function AuthNotice() {
  const status = useSyncExternalStore(authRefresher.subscribe, authRefresher.getStatus)
  const [isRetrying, setIsRetrying] = useState(false)

  if (status === 'idle') return null

  const { title, guide } = COPY[status]

  // 연결이 끊긴 동안에는 결과가 나올 때까지 몇 초 걸리므로, 그동안 버튼 문구로 눌린 것을 알린다.
  const handleRetry = () => {
    if (isRetrying) return
    setIsRetrying(true)
    recoverAuthSession()
      .catch(handleAuthFailure)
      .finally(() => setIsRetrying(false))
  }

  return (
    <div className='authNotice'>
      {/* 버튼 문구가 바뀔 때 안내를 다시 읽지 않도록 문구에만 role 을 준다. */}
      <div className='authNotice-copy' role='alert'>
        <span className='authNotice-title'>{title}</span>
        <span className='authNotice-guide'>{guide}</span>
      </div>
      {/* disabled 로 막으면 키보드 포커스가 사라져 aria-disabled 를 쓴다. */}
      <button type='button' className='authNotice-retry' aria-disabled={isRetrying} onClick={handleRetry}>
        {isRetrying ? '확인 중...' : '다시 시도'}
      </button>
    </div>
  )
}
