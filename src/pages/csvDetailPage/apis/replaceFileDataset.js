import { getUploadTimeoutMs, REPLACE_TIMEOUT_MESSAGE } from '../../../apis/requestTimeout'
import { apiPutPrivate } from '../../../utils/ApiUtil'
import { invalidateEventListCache } from '../../../utils/eventListCache'
import { submitFileReplace } from '../utils/fileEventEdit'

// FILE 이벤트 명단 교체. 실패는 HTTP 상태 코드(400/403/404/409)와 error.errorMessage 로 온다.
// searchPlaceholders 를 빼면 서버가 저장된 예시를 그대로 두므로, 지운 예시가 남지 않게 비었어도 항상 보낸다.
export const replaceFileDataset = async ({
  eventId,
  file,
  searchColumns,
  displayColumns,
  searchPlaceholders,
}) => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append(
    'request',
    new Blob([JSON.stringify({ searchColumns, displayColumns, searchPlaceholders })], {
      type: 'application/json',
    }),
  )

  return submitFileReplace({
    send: () =>
      apiPutPrivate(`/v1/events/${eventId}/file`, formData, {
        // 인스턴스 기본값인 JSON 헤더를 덮어써 FormData 가 JSON 으로 바뀌지 않게 한다.
        // 브라우저에서는 axios 가 이 값을 지우고, 경계값이 붙은 multipart 헤더를 브라우저가 만든다.
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: getUploadTimeoutMs(file.size),
        timeoutErrorMessage: REPLACE_TIMEOUT_MESSAGE,
      }),
    invalidateCache: invalidateEventListCache,
  })
}
