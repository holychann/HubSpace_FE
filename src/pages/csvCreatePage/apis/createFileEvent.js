import { CREATE_TIMEOUT_MESSAGE, getUploadTimeoutMs } from '../../../apis/requestTimeout'
import { apiPostPrivate } from '../../../utils/ApiUtil'
import { invalidateEventListCache } from '../../../utils/eventListCache'
import { submitFileEvent } from '../utils/fileEventCreate'

// 로컬 미리보기에서는 apiPostPrivate 가 서버에 보내지 않고 성공을 돌려줘 생성 로딩 화면만 확인할 수 있다.
export const createFileEvent = async ({
  file,
  eventTitle,
  count,
  searchColumns,
  displayColumns,
  searchPlaceholders,
}) => {
  const requestPayload = {
    eventTitle,
    count,
    searchColumns,
    displayColumns: displayColumns ?? null,
    searchPlaceholders,
    eventType: 'FILE',
  }

  const formData = new FormData()
  formData.append('file', file)
  formData.append('request', new Blob([JSON.stringify(requestPayload)], { type: 'application/json' }))

  return submitFileEvent({
    send: () =>
      apiPostPrivate('/v1/events/file', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: getUploadTimeoutMs(file.size),
        timeoutErrorMessage: CREATE_TIMEOUT_MESSAGE,
      }),
    invalidateCache: invalidateEventListCache,
  })
}
