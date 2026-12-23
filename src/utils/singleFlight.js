import { AuthSessionChangedError } from './authRefresh.js'

// 같은 키의 요청이 진행 중이면 새로 보내지 않고 그 결과를 함께 기다리게 한다.
// createApiClient.js 는 진행 중인 같은 요청을 오류로 막으므로, 두 곳에서 같은 것을 읽거나
// 탭을 빠르게 오가며 같은 목록을 다시 읽을 때 이것으로 감싼다. 끝난 결과는 보관하지 않는다.
export const createSingleFlight = () => {
  const inFlight = new Map()

  return (key, start) => {
    if (!inFlight.has(key)) inFlight.set(key, start().finally(() => inFlight.delete(key)))
    return inFlight.get(key)
  }
}

// 로그인한 계정에 딸린 값을 읽을 때 쓴다. 다른 세션이 보낸 같은 요청에는 합류하지 않고,
// 응답을 기다리는 동안 로그아웃·재로그인했으면 성공이든 실패든 결과를 버리고 AuthSessionChangedError 를 던진다.
export const createSessionSingleFlight = (getSessionId) => {
  const singleFlight = createSingleFlight()

  return (key, start) => {
    const sessionId = getSessionId()
    const assertSameSession = () => {
      if (getSessionId() !== sessionId) throw new AuthSessionChangedError()
    }

    return singleFlight(`${sessionId ?? ''}::${key}`, () =>
      start().then(
        (result) => {
          assertSameSession()
          return result
        },
        (error) => {
          assertSameSession()
          throw error
        },
      ),
    )
  }
}
