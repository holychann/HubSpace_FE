import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

const HOME_URL = 'https://listtofind.com/'
const HOME_TITLE = 'ListToFind(리스트투파인드) - 명단 조회 서비스'

const NO_INDEX_TITLES = {
  '/privacy': '개인정보처리방침 - ListToFind',
  '/terms': '이용약관 - ListToFind',
  '/contact': '문의하기 - ListToFind',
  '/guide': '이용 방법 - ListToFind',
}

// 조회·결과 화면은 각 페이지가 이벤트 제목으로 document.title 을 직접 관리한다.
const DYNAMIC_TITLE_PATHS = new Set(['/search', '/result'])

const ensureMetaTag = (name) => {
  let metaTag = document.head.querySelector(`meta[name="${name}"]`)

  if (!metaTag) {
    metaTag = document.createElement('meta')
    metaTag.setAttribute('name', name)
    document.head.appendChild(metaTag)
  }

  return metaTag
}

const ensureCanonicalLink = () => {
  let canonicalLink = document.head.querySelector('link[rel="canonical"]')

  if (!canonicalLink) {
    canonicalLink = document.createElement('link')
    canonicalLink.setAttribute('rel', 'canonical')
    document.head.appendChild(canonicalLink)
  }

  return canonicalLink
}

export default function SeoController() {
  const { pathname } = useLocation()

  useEffect(() => {
    const isHomePage = pathname === '/'
    const robotsMeta = ensureMetaTag('robots')
    const canonicalLink = document.head.querySelector('link[rel="canonical"]')

    if (isHomePage) {
      document.title = HOME_TITLE
      robotsMeta.setAttribute('content', 'index, follow, max-image-preview:large')
      ensureCanonicalLink().setAttribute('href', HOME_URL)
      return
    }

    if (!DYNAMIC_TITLE_PATHS.has(pathname)) {
      document.title = NO_INDEX_TITLES[pathname] || 'ListToFind'
    }
    robotsMeta.setAttribute('content', 'noindex, nofollow')
    canonicalLink?.remove()
  }, [pathname])

  return <Outlet />
}
