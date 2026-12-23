// 지금 동기화의 진행 상태. 최대 65초가 걸려 그사이 관리 화면을 나갔다 돌아올 수 있으므로 화면 밖에 둔다.
// 브라우저 전역에 기대지 않아 node --test 로 검사한다. 화면과의 연결은 usePageSync.js 에서 한다.
import { getSyncFailure, getSyncResult } from './pageSyncResult.js'

// 진행 중인 것이 없을 때도 늘 같은 배열을 돌려줘야 useSyncExternalStore 가 바뀌지 않은 것으로 본다.
const NONE = []

const createListeners = () => {
  const listeners = new Set()
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    notify: (event) => listeners.forEach((listener) => listener(event)),
  }
}

/**
 * @param getSessionId 지금 로그인 세션의 id 를 돌려주는 함수
 * @param syncPage     페이지 id 를 받아 동기화하는 함수. 실패하면 ServiceAdminError 를 던진다
 * @param showToast    결과를 알리는 함수. { succeeded, message } 를 받는다
 */
export const createPageSyncStore = ({ getSessionId, syncPage, showToast }) => {
  // 세션 id → 그 세션이 동기화하고 있는 페이지 id 들. 계정이 바뀌면 이전 계정의 진행 상태가 보이지 않는다.
  const syncingIdsBySession = new Map()
  const changes = createListeners()
  const finishes = createListeners()

  const getIdsOf = (sessionId) => syncingIdsBySession.get(sessionId) ?? NONE
  const setIdsOf = (sessionId, ids) => {
    if (ids.length > 0) syncingIdsBySession.set(sessionId, ids)
    else syncingIdsBySession.delete(sessionId)
    changes.notify()
  }

  const sync = async (id) => {
    const sessionId = getSessionId()
    if (getIdsOf(sessionId).includes(id)) return

    setIdsOf(sessionId, [...getIdsOf(sessionId), id])
    let result
    try {
      result = await syncPage(id).then(getSyncResult, getSyncFailure)
    } finally {
      setIdsOf(sessionId, getIdsOf(sessionId).filter((syncingId) => syncingId !== id))
    }

    // 기다리는 동안 로그아웃하거나 다른 계정으로 로그인했다. 이전 계정의 결과를 새 계정에 알리지 않는다.
    if (getSessionId() !== sessionId) return
    const { succeeded, toast: message, next } = result
    if (message) showToast({ succeeded, message })
    if (next !== 'stay') finishes.notify({ id, next })
  }

  return {
    sync,
    /** 지금 세션이 동기화하고 있는 페이지 id 들. 바뀌지 않았으면 같은 배열이다 */
    getSyncingIds: () => getIdsOf(getSessionId()),
    /** 진행 상태가 바뀔 때마다 부른다 */
    subscribe: changes.subscribe,
    /** 화면을 새로 읽어야 하는 결과가 나오면 { id, next } 로 부른다. next 는 pageSyncResult.js 의 값이다 */
    subscribeFinish: finishes.subscribe,
  }
}
