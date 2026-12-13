import { isLocalPreviewMode } from '../../../mocks/localPreview.js'

export function formatDate(createdAt) {
  if (!createdAt) return ''

  const date = new Date(createdAt)

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}.${month}.${day}`
}

export function makeSearchUrl(id) {
  if (!id) return ''

  const origin = isLocalPreviewMode ? window.location.origin : 'https://hubspacekw.com'
  return `${origin}/search?eventId=${encodeURIComponent(id)}`
}

// 대시보드 링크를 새 탭으로 열 때 http/https 주소만 허용해 안전하지 않은 스킴(javascript: 등)을 걸러낸다.
export function toSafeHttpUrl(url) {
  if (typeof url !== 'string') return null

  const trimmed = url.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed.href
  } catch {
    return null
  }
}
