import { isLocalPreviewMode } from '../../../mocks/localPreview.js'
import { getExpiration } from '../../../utils/eventExpiration.js'

export function formatDate(createdAt) {
  if (!createdAt) return ''

  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return ''

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}.${month}.${day}`
}

const toCountText = (value) => value.toLocaleString('ko-KR')
const isCount = (value) => typeof value === 'number' && Number.isFinite(value)

// 진행 중 카드의 메타 줄. 생성일 · 등록/응답 인원 · 조회 수 · 자동 종료 예정일 순서이고, 값이 없거나 읽을 수 없는 항목은 뺀다.
// isSoon 은 종료가 7일 이내로 다가온 예정일에만 true 다.
export function getEventMetaItems(event, now = new Date()) {
  const items = []

  const createdDate = formatDate(event.createdAt)
  if (createdDate) items.push({ key: 'created', text: `${createdDate} 생성`, isSoon: false })

  // 예전 캐시나 예외 응답에는 인원이 없을 수 있다. 0 은 정상 값이라 그대로 보여준다.
  if (isCount(event.count)) {
    const count = toCountText(event.count)
    const text = event.eventType === 'FORM' ? `응답 ${count}건` : `명단 ${count}명`
    items.push({ key: 'count', text, isSoon: false })
  }

  const viewCount = isCount(event.viewCount) ? event.viewCount : 0
  items.push({ key: 'view', text: `조회 ${toCountText(viewCount)}회`, isSoon: false })

  // 종료된 페이지는 예정일이 남아 있어도 보여주지 않는다.
  const expiration = event.isActive === true ? getExpiration(event.activeUntil, now) : null
  if (expiration) items.push({ key: 'expires', text: `${expiration.date} 만료`, isSoon: expiration.isSoon })

  return items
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
