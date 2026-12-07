import api from '../../../apis/ApiClient'
import { invalidateEventListCache } from '../../../utils/eventListCache'
import { getLocalPreviewPrivatePost, isLocalPreviewMode } from '../../../mocks/localPreview'

export const createFileEvent = async ({ file, eventTitle, count, searchColumns, displayColumns }) => {
  const requestPayload = {
    eventTitle,
    count,
    searchColumns,
    displayColumns: displayColumns ?? null,
    eventType: 'FILE',
  }

  const formData = new FormData()
  formData.append('file', file)
  formData.append('request', new Blob([JSON.stringify(requestPayload)], { type: 'application/json' }))

  // 로컬 미리보기에서는 서버에 보내지 않고 생성 로딩 화면만 확인할 수 있게 성공을 돌려받는다.
  const response = isLocalPreviewMode
    ? await getLocalPreviewPrivatePost('/v1/events/file')
    : await api.post('/v1/events/file', formData, {
        requireAuth: true,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })

  invalidateEventListCache()
  return response
}
