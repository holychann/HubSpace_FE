// 관리자 조치 모달의 버튼을 켜는 조건과 보낼 값. 브라우저 전역에 기대지 않아 node --test 로 검사한다.

// 서버(Java String.length)와 입력칸의 maxLength 가 모두 UTF-16 단위로 센다.
export const REASON_MAX_LENGTH = 200

export const isReasonValid = (reason) => {
  const { length } = reason.trim()
  return length >= 1 && length <= REASON_MAX_LENGTH
}

// 되돌릴 수 없는 조치라 대소문자까지 그대로 입력해야 한다. 이메일이 없는 회원은 확인할 수 없어 켤 수 없다.
export const isWithdrawEmailMatched = (email, memberEmail) => Boolean(memberEmail) && email.trim() === memberEmail

export const toReasonBody = ({ reason }) => ({ reason: reason.trim() })

export const toWithdrawBody = ({ reason, email }) => ({ reason: reason.trim(), email: email.trim() })
