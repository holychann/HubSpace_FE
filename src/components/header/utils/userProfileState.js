// 헤더와 서비스 관리 게이트가 쓰는 프로필의 상태 규칙. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
//
// sessionId  이 프로필을 읽은 로그인 세션
// isAdmin    아직 모르면 null
// status     'loading'(조회하는 중) | 'ready' | 'error' | 'signedOut'(세션이 끝났거나 끝나는 중)
// isStored   저장소에 있는 값인지. 이름이 없는 계정은 저장하지 않으므로 조회했어도 false 다
// endedSessionId  프로필이 지워진 세션. 다시 조회하지 않는다
//
// current 는 저장소를 지금 읽은 값 { sessionId, nickname, isAdmin, hasSession } 이다.
const isStoredProfile = ({ nickname, isAdmin }) => nickname !== null && isAdmin !== null

// 화면에 들어올 때의 상태. 토큰이 만료돼 있어도 조회하면서 복구하므로 세션이 있는지는 보지 않는다.
export const createProfileState = (current) => {
  const { sessionId, nickname, isAdmin } = current
  const isStored = isStoredProfile(current)
  return { sessionId, nickname, isAdmin, isStored, endedSessionId: null, status: isStored ? 'ready' : 'loading' }
}

// 저장된 값이나 세션이 바뀌었을 수 있을 때의 상태. 달라진 것이 없으면 받은 상태를 그대로 돌려준다.
export const syncProfileState = (state, current) => {
  const { sessionId, nickname, isAdmin, hasSession } = current
  const isSameSession = state.sessionId === sessionId

  if (isStoredProfile(current)) {
    const isUnchanged =
      isSameSession && state.isStored && state.nickname === nickname && state.isAdmin === isAdmin
    return isUnchanged ? state : createProfileState(current)
  }

  // 처음부터 저장된 값 없이 조회했거나 조회하는 중이다. 그사이 권한을 잃었으면(COMMON-403) 그것만 따라간다.
  if (isSameSession && !state.isStored && state.status !== 'signedOut') {
    return isAdmin === null || isAdmin === state.isAdmin ? state : { ...state, isAdmin }
  }

  // 저장된 값이 비워졌거나 세션이 바뀌었다. 이전 계정의 값을 남기지 않고, 새 세션이 있으면 그 세션으로 조회한다.
  // 로그인·로그아웃은 프로필, 토큰, 세션 id 순서로 바꾸고 다른 탭에는 한 키씩 보인다. 프로필만 지워진 때의 세션은
  // 곧 끝나므로 조회하지 않는다. 조회하면 사라진 토큰을 갱신하려다 로그인 만료 안내가 뜬다.
  const endedSessionId = isSameSession && state.isStored ? sessionId : state.endedSessionId
  const canLoad = hasSession && sessionId !== endedSessionId
  return {
    sessionId,
    nickname,
    isAdmin: null,
    isStored: false,
    endedSessionId,
    status: canLoad ? 'loading' : 'signedOut',
  }
}

// sessionId 세션에서 시작한 조회가 끝났을 때의 상태. 실패했으면 profile 이 null 이다.
export const settleProfileState = (state, sessionId, profile) => {
  if (state.status !== 'loading' || state.sessionId !== sessionId) return state
  return profile ? { ...state, ...profile, status: 'ready' } : { ...state, status: 'error' }
}

export const retryProfileState = (state) => ({ ...state, status: 'loading' })
