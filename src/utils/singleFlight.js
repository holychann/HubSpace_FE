import { AuthSessionChangedError } from './authRefresh.js'

// 같은 키의 요청이 진행 중이면 새로 보내지 않고 그 결과를 함께 기다리게 한다.
// createApiClient.js 는 진행 중인 같은 요청을 오류로 막으므로, 두 곳에서 같은 것을 읽거나
// 탭을 빠르게 오가며 같은 목록을 다시 읽을 때 이것으로 감싼다. 끝난 결과는 보관하지 않는다.
//
// 데이터를 바꾸는 요청이 끝나면 expire() 를 부른다. 그 전에 보낸 조회에는 바뀐 내용이 없을 수 있어 더는 합류하지 않는다.
// 겹쳐 보내면 createApiClient.js 가 막으므로, 앞선 조회가 끝나길 기다렸다가 새로 보낸다.
export const createSingleFlight = () => {
  const inFlight = new Map()
  let version = 0

  const singleFlight = (key, start) => {
    const current = inFlight.get(key)
    if (current?.version === version) return current.promise
    if (current) {
      const retry = () => singleFlight(key, start)
      return current.promise.then(retry, retry)
    }
    const promise = start().finally(() => inFlight.delete(key))
    inFlight.set(key, { promise, version })
    return promise
  }
  singleFlight.expire = () => {
    version += 1
  }
  return singleFlight
}

// 로그인한 계정에 딸린 값을 읽을 때 쓴다. 다른 세션이 보낸 같은 요청에는 합류하지 않고,
// 응답을 기다리는 동안 로그아웃·재로그인했으면 성공이든 실패든 결과를 버리고 AuthSessionChangedError 를 던진다.
export const createSessionSingleFlight = (getSessionId) => {
  const singleFlight = createSingleFlight()

  const sessionSingleFlight = (key, start) => {
    const sessionId = getSessionId()
    const assertSameSession = () => {
      if (getSessionId() !== sessionId) throw new AuthSessionChangedError()
    }

    return singleFlight(`${sessionId ?? ''}::${key}`, async () => {
      // 앞선 조회가 끝나길 기다렸다가 보낼 때는 그사이 세션이 바뀌었을 수 있다. 새 계정의 토큰으로 보내지 않는다.
      assertSameSession()
      return start().then(
        (result) => {
          assertSameSession()
          return result
        },
        (error) => {
          assertSameSession()
          throw error
        },
      )
    })
  }
  sessionSingleFlight.expire = singleFlight.expire
  return sessionSingleFlight
}
