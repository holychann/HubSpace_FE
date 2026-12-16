// 브라우저 전역(window, localStorage)을 쓰지 않는 토큰 계산. node --test 에서 그대로 불러온다.

// 만료까지 이 시간보다 적게 남으면 미리 갱신한다.
export const REFRESH_THRESHOLD_MS = 60 * 1000

// JWT payload 를 읽는다. 서명은 서버가 검증하므로 여기서는 읽기만 한다. 읽지 못하면 throw.
// payload 는 패딩 없는 base64url 이고, 계정 이름(sub)에 한글 같은 여러 바이트 문자가 있을 수 있어 UTF-8 로 푼다.
// UTF-8 이 아닌 바이트를 대체 문자로 고쳐 읽으면 다른 계정 이름이 되므로 읽기 실패로 본다(fatal).
const readTokenPayload = (token) => {
  const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}

// JWT payload 의 exp(초)를 밀리초로 돌려준다. 읽지 못하면 0.
export const getTokenExpiresAt = (token) => {
  try {
    const exp = readTokenPayload(token).exp
    return Number.isFinite(exp) ? exp * 1000 : 0
  } catch {
    return 0
  }
}

// JWT payload 의 sub(계정 이름)를 돌려준다. 읽지 못하거나 비어 있으면 null.
export const getTokenSubject = (token) => {
  try {
    const sub = readTokenPayload(token).sub
    return typeof sub === 'string' && sub !== '' ? sub : null
  } catch {
    return null
  }
}

// token 이 originalToken 과 다른 계정의 토큰인지. 계정을 확인할 수 없는 token 도 다른 계정으로 본다.
// originalToken 에서 계정을 읽지 못하면(sub 없는 예전 토큰, 토큰 없이 시작한 복구) 비교하지 않고 false.
export const isOtherAccountToken = (originalToken, token) => {
  const subject = getTokenSubject(originalToken)
  return subject !== null && getTokenSubject(token) !== subject
}
