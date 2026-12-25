// 빌드된 index.html 을 틀로 화면별 HTML 을 만든다. 파일을 읽고 쓰는 일은 scripts/prerender.js 가 한다.

// 바꿀 자리가 정확히 하나가 아니면 멈춘다. 검색 정보가 틀린 채로 배포되지 않게 빌드를 실패시킨다.
const replaceOnce = (html, name, pattern, replacement) => {
  const count = [...html.matchAll(new RegExp(pattern, 'g'))].length
  if (count !== 1) throw new Error(`index.html 에서 ${name} 자리가 하나여야 하는데 ${count}개입니다.`)
  // 문자열로 넘기면 본문의 $ 가 치환 기호로 읽히므로 함수로 넘긴다.
  return html.replace(new RegExp(pattern), replacement)
}

const escapeHtml = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const setMeta = (html, key, content) =>
  replaceOnce(
    html,
    key,
    `(<meta\\s+(?:name|property)="${key}"\\s+content=")[^"]*(")`,
    (_, before, after) => `${before}${escapeHtml(content)}${after}`,
  )

// WebSite 구조화 데이터는 홈을 설명하는 것이라 홈이 아닌 HTML 에서는 뺀다.
const removeStructuredData = (html) =>
  replaceOnce(html, '구조화 데이터', '\\s*<script type="application/ld\\+json">[\\s\\S]*?</script>', () => '')

const setBody = (html, bodyHtml) =>
  replaceOnce(html, 'root', '<div id="root"></div>', () => `<div id="root">${bodyHtml}</div>`)

const setHead = (html, { title, description, url }) => {
  let result = removeStructuredData(html)
  result = replaceOnce(result, 'title', '<title>[^<]*</title>', () => `<title>${escapeHtml(title)}</title>`)
  result = replaceOnce(
    result,
    'canonical',
    '<link rel="canonical" href="[^"]*"',
    () => `<link rel="canonical" href="${escapeHtml(url)}"`,
  )
  for (const key of ['description', 'og:description', 'twitter:description']) result = setMeta(result, key, description)
  for (const key of ['og:title', 'twitter:title']) result = setMeta(result, key, title)
  return setMeta(result, 'og:url', url)
}

// 홈의 검색 정보는 index.html 에 적힌 것을 그대로 쓴다.
export const fillPublicPage = (template, page, bodyHtml) =>
  setBody(page.path === '/' ? template : setHead(template, page), bodyHtml)

// 공개 화면이 아닌 주소(조회·결과·관리 등)가 받는 빈 화면. 검색에서 뺀다.
// 조회 링크를 카카오톡 등에 공유할 때 미리보기에 쓰이므로 og 태그와 제목은 남긴다.
export const fillAppShell = (template) => {
  const html = setMeta(removeStructuredData(template), 'robots', 'noindex, nofollow')
  return replaceOnce(html, 'canonical', '\\s*<link rel="canonical"[^>]*>', () => '')
}
