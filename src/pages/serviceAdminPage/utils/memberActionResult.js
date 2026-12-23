// 관리자 조치(회원의 이용 정지·정지 해제·탈퇴 처리, 조회 페이지의 강제 종료)의 결과마다 화면이 할 일을 정한다.
// 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// next    'reload'(모달을 닫고 상세를 다시 부름) | 'list'(모달을 닫고 목록으로) | 'stay'(모달과 입력을 그대로 둠)
// toast   토스트로 보일 문구
// inline  모달 안에 보일 문구
// refresh true 면 모달과 입력을 둔 채 뒤에서 회원 정보를 다시 부른다
import { ADMIN_WITHDRAW_UNKNOWN_MESSAGE } from '../../../apis/requestTimeout.js'

export const ACTION_FALLBACK_MESSAGES = {
  lock: '이용을 정지하지 못했어요. 잠시 후 다시 시도해 주세요.',
  unlock: '이용 정지를 풀지 못했어요. 잠시 후 다시 시도해 주세요.',
  withdraw: '탈퇴 처리를 하지 못했어요. 잠시 후 다시 시도해 주세요.',
  close: '조회 페이지를 강제 종료하지 못했어요. 잠시 후 다시 시도해 주세요.',
}

const SUCCESSES = {
  lock: { next: 'reload', toast: '이용을 정지했어요.' },
  unlock: { next: 'reload', toast: '이용 정지를 풀었어요.' },
  withdraw: { next: 'list', toast: '탈퇴 처리했어요.' },
  close: { next: 'reload', toast: '조회 페이지를 강제 종료했어요.' },
}

export const getActionSuccess = (action) => SUCCESSES[action]

/**
 * @param action 'lock' | 'unlock' | 'withdraw' | 'close'
 * @param error  ServiceAdminError
 */
export const getActionFailure = (action, error) => {
  const { kind, code, status, message } = error

  // 같은 요청이 이미 진행 중이다. 결과는 그 요청이 보여 준다.
  if (kind === 'duplicate') return { next: 'stay' }

  switch (code) {
    // ServiceAdminGate 가 대시보드로 보낸다.
    case 'COMMON-403':
      return { next: 'stay' }
    case 'USER-404':
    case 'EVENT-404':
      return { next: 'list', toast: message }
    case 'ADMIN-403':
    case 'ADMIN-409':
      return { next: 'reload', toast: message }
    // 화면을 연 뒤 이메일이 바뀌었을 수 있다. 새 이메일을 입력하면 버튼이 켜지게 회원 정보를 새로 읽는다.
    case 'ADMIN-422':
      return { next: 'stay', inline: message, refresh: true }
    case 'ADMIN-400':
    case 'ADMIN-500':
      return { next: 'stay', inline: message }
    default:
  }

  // 탈퇴는 서버에서 어디까지 지웠는지 모를 때 같은 내용으로 다시 보내 확인하므로 입력을 남긴다.
  if (action === 'withdraw' && (kind === 'unknown' || status >= 500)) {
    return { next: 'stay', inline: ADMIN_WITHDRAW_UNKNOWN_MESSAGE }
  }
  if (kind === 'unknown') return { next: 'reload', toast: message }

  return { next: 'stay', inline: ACTION_FALLBACK_MESSAGES[action] }
}
