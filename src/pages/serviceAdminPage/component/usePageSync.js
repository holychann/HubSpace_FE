import { useEffect, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { getAuthSessionId } from '../../../utils/authStorage'
import { syncPage } from '../apis/serviceAdminApi'
import { createPageSyncStore } from '../utils/pageSyncStore'
import { FAILURE_TOAST_DURATION_MS } from './useMemberAction'

// 관리 화면을 나갔다 돌아와도 진행 상태가 이어지게 앱에 하나만 둔다.
const { sync, getSyncingIds, subscribe, subscribeFinish } = createPageSyncStore({
  getSessionId: getAuthSessionId,
  syncPage,
  showToast: ({ succeeded, message }) =>
    succeeded ? toast.success(message) : toast.error(message, { duration: FAILURE_TOAST_DURATION_MS }),
})

/**
 * 어느 화면에서 누른 것이든 지금 동기화가 끝나 화면을 새로 읽어야 할 때 onFinish 를 부른다.
 * @param onFinish { id, next } 를 받는다. next 는 pageSyncResult.js 의 값이다
 */
export const usePageSyncFinish = (onFinish) => {
  useEffect(() => subscribeFinish(onFinish), [onFinish])
}

/** @returns syncingIds 는 지금 동기화하는 페이지들, sync(id) 는 새로 시작하는 함수 */
export const usePageSync = (onFinish) => {
  usePageSyncFinish(onFinish)
  return { syncingIds: useSyncExternalStore(subscribe, getSyncingIds), sync }
}
