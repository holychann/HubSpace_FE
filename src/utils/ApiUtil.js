import api from '../apis/ApiClient.js'
import {
  getLocalPreviewPrivateGet,
  getLocalPreviewPrivatePatch,
  getLocalPreviewPrivatePost,
  getLocalPreviewPrivatePut,
  getLocalPreviewPublicGet,
  isLocalPreviewMode,
} from '../mocks/localPreview.js'

// Public GET / POST
export const apiGetPublic = (url, config = {}) =>
  isLocalPreviewMode && url.startsWith('/v1/events/preview-')
    ? getLocalPreviewPublicGet(url)
    : api.get(url, { ...config, requireAuth: false })
export const apiPostPublic = (url, data, config = {}) =>
  api.post(url, data, { ...config, requireAuth: false })

// axios 는 본문 객체를 옮겨 담으면서 이름이 __proto__, constructor, prototype 인 키를 버린다.
// 입력 예시는 운영자가 정한 항목 이름이 키라서, 버려지지 않게 먼저 글자로 바꿔 넘긴다.
// 이미 글자인 본문이나 파일이 든 FormData 처럼 보통 객체가 아닌 것은 그대로 둔다.
const toRequestBody = (data) =>
  Object.prototype.toString.call(data) === '[object Object]' ? JSON.stringify(data) : data

// Private GET / POST / PUT / PATCH / DELETE
export const apiGetPrivate = (url, config = {}) =>
  isLocalPreviewMode
    ? getLocalPreviewPrivateGet(url)
    : api.get(url, { ...config, requireAuth: true })
export const apiPostPrivate = (url, data, config = {}) =>
  isLocalPreviewMode &&
  (url === '/v1/events/form' ||
    url === '/v1/events/file' ||
    url === '/v1/events/sheet' ||
    /^\/v1\/sheets\/(picker-token|tabs|rows)$/.test(url) ||
    /^\/v1\/events\/preview-[^/]+\/sheet\/sync$/.test(url) ||
    /^\/v1\/events\/preview-[^/]+\/(close|restore)$/.test(url) ||
    /^\/v1\/admin\/members\/[^/]+\/(lock|unlock|withdraw)$/.test(url) ||
    /^\/v1\/admin\/pages\/[^/]+\/close$/.test(url) ||
    /^\/v1\/admin\/pages\/[^/]+\/sync$/.test(url))
    ? getLocalPreviewPrivatePost(url, data, config)
    : api.post(url, toRequestBody(data), { ...config, requireAuth: true })
export const apiPutPrivate = (url, data, config = {}) =>
  isLocalPreviewMode && /^\/v1\/events\/preview-[^/]+\/(file|sheet)$/.test(url)
    ? getLocalPreviewPrivatePut(url, data)
    : api.put(url, toRequestBody(data), { ...config, requireAuth: true })
export const apiPatchPrivate = (url, data, config = {}) =>
  isLocalPreviewMode && /^\/v1\/events\/preview-[^/]+\/(title|search-placeholders)$/.test(url)
    ? getLocalPreviewPrivatePatch(url)
    : api.patch(url, toRequestBody(data), { ...config, requireAuth: true })
export const apiDeletePrivate = (url, config = {}) =>
  api.delete(url, { ...config, requireAuth: true })
