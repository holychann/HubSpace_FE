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
    : api.post(url, data, { ...config, requireAuth: true })
export const apiPutPrivate = (url, data, config = {}) =>
  isLocalPreviewMode && /^\/v1\/events\/preview-[^/]+\/(file|sheet)$/.test(url)
    ? getLocalPreviewPrivatePut(url, data)
    : api.put(url, data, { ...config, requireAuth: true })
export const apiPatchPrivate = (url, data, config = {}) =>
  isLocalPreviewMode && /^\/v1\/events\/preview-[^/]+\/title$/.test(url)
    ? getLocalPreviewPrivatePatch(url)
    : api.patch(url, data, { ...config, requireAuth: true })
export const apiDeletePrivate = (url, config = {}) =>
  api.delete(url, { ...config, requireAuth: true })
