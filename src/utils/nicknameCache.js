// 헤더에 보일 닉네임과 서비스 관리자 여부. 새로고침해도 GET /user 를 다시 부르지 않도록 토큰과 같은 localStorage 에 둔다.
// 로그인·로그아웃 때 authStorage 가 비운다. 이메일 같은 다른 사용자 정보는 저장하지 않는다.
// 관리자 여부는 메뉴를 보일지와 /admin 에 들어갈지에만 쓴다. 실제 차단은 서버가 요청마다 한다.
const NICKNAME_KEY = 'userNickname'
const IS_ADMIN_KEY = 'userIsAdmin'
const PROFILE_EVENT_NAME = 'user-profile-changed'
// authStorage.js 가 로그인·로그아웃마다 바꾸는 세션 id 의 키. authStorage 가 이 파일을 불러오므로 가져오지 않고 따로 적는다.
const SESSION_ID_KEY = 'authSessionId'
const WATCHED_KEYS = [NICKNAME_KEY, IS_ADMIN_KEY, SESSION_ID_KEY]

// node --test 에는 window 가 없다.
const emitProfileChange = () => {
  globalThis.window?.dispatchEvent(new Event(PROFILE_EVENT_NAME))
}

export const getCachedNickname = () => localStorage.getItem(NICKNAME_KEY)

// 저장한 적이 없거나 알 수 없는 값이면 null(모름)이다.
export const getCachedIsAdmin = () => {
  const stored = localStorage.getItem(IS_ADMIN_KEY)
  if (stored === 'true') return true
  if (stored === 'false') return false
  return null
}

// 관리자 여부를 저장하기 전에 로그인한 세션은 닉네임만 있다. 둘 다 있을 때만 GET /user 를 건너뛴다.
export const hasCachedProfile = () => getCachedNickname() !== null && getCachedIsAdmin() !== null

// 두 값은 응답 하나에서 함께 저장한다. 빈 이름을 저장하면 다음 진입 때 캐시가 있는 것으로 보고 조회를 건너뛰므로 둘 다 저장하지 않는다.
export const saveUserProfile = ({ nickname, isAdmin }) => {
  if (!nickname) return
  localStorage.setItem(NICKNAME_KEY, nickname)
  localStorage.setItem(IS_ADMIN_KEY, isAdmin === true ? 'true' : 'false')
  emitProfileChange()
}

// 관리자 API 가 권한이 없다고 답했을 때(COMMON-403) 부른다.
export const markNotAdmin = () => {
  localStorage.setItem(IS_ADMIN_KEY, 'false')
  emitProfileChange()
}

export const clearNicknameCache = () => {
  localStorage.removeItem(NICKNAME_KEY)
  localStorage.removeItem(IS_ADMIN_KEY)
  emitProfileChange()
}

// 저장 값이 바뀔 때마다 onChange 를 부른다. 정리 함수를 돌려준다.
// 다른 탭에서 로그아웃하거나 다른 계정으로 로그인한 것도 storage 이벤트로 알린다. 저장소가 통째로 지워지면 key 가 null 이다.
export const subscribeUserProfile = (onChange) => {
  const handleStorage = (e) => {
    if (e.key === null || WATCHED_KEYS.includes(e.key)) onChange()
  }
  window.addEventListener(PROFILE_EVENT_NAME, onChange)
  window.addEventListener('storage', handleStorage)
  return () => {
    window.removeEventListener(PROFILE_EVENT_NAME, onChange)
    window.removeEventListener('storage', handleStorage)
  }
}
