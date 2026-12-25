// node --test 로 실행한다. 빌드 결과와 구조가 같은 index.html 을 틀로 써서, index.html 을 고쳐 틀이 어긋나면 여기서 먼저 알 수 있다.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PUBLIC_PAGES, findPublicPage } from '../components/seo/publicPages.js'
import { fillAppShell, fillPublicPage } from './pageHtml.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const template = read('../../index.html')
const sitemap = read('../../public/sitemap.xml')

const metaContent = (html, key) => html.match(new RegExp(`<meta\\s+(?:name|property)="${key}"\\s+content="([^"]*)"`))?.[1]
const titleOf = (html) => html.match(/<title>([^<]*)<\/title>/)?.[1]
const canonicalOf = (html) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]

test('홈은 index.html 의 검색 정보를 그대로 두고 본문만 채운다', () => {
  const html = fillPublicPage(template, findPublicPage('/'), '<h1>홈</h1>')

  assert.equal(html, template.replace('<div id="root"></div>', '<div id="root"><h1>홈</h1></div>'))
  assert.equal(titleOf(html), findPublicPage('/').title)
  assert.equal(canonicalOf(html), findPublicPage('/').url)
  assert.match(metaContent(html, 'robots'), /^index, follow/)
})

for (const path of ['/guide', '/contact']) {
  test(`${path} 는 자기 제목·설명·주소를 쓰고 검색을 허용한다`, () => {
    const page = findPublicPage(path)
    const html = fillPublicPage(template, page, '<h1>본문</h1>')

    assert.equal(titleOf(html), page.title)
    assert.equal(canonicalOf(html), `https://listtofind.com${path}`)
    assert.match(metaContent(html, 'robots'), /^index, follow/)
    for (const key of ['description', 'og:description', 'twitter:description']) {
      assert.equal(metaContent(html, key), page.description, key)
    }
    for (const key of ['og:title', 'twitter:title']) assert.equal(metaContent(html, key), page.title, key)
    assert.equal(metaContent(html, 'og:url'), page.url)
    // WebSite 구조화 데이터는 홈을 설명하므로 홈에만 둔다.
    assert.doesNotMatch(html, /application\/ld\+json/)
    assert.match(html, /<div id="root"><h1>본문<\/h1><\/div>/)
  })
}

test('본문에 $ 가 있어도 그대로 들어간다', () => {
  const html = fillPublicPage(template, findPublicPage('/guide'), "<p>$& $1 $' 원</p>")

  assert.ok(html.includes(`<div id="root"><p>$& $1 $' 원</p></div>`))
})

test('app.html 은 본문이 비고 검색에서 빠지며, 공유 미리보기 태그는 남는다', () => {
  const html = fillAppShell(template)

  assert.equal(metaContent(html, 'robots'), 'noindex, nofollow')
  assert.equal(canonicalOf(html), undefined)
  assert.doesNotMatch(html, /application\/ld\+json/)
  assert.match(html, /<div id="root"><\/div>/)
  for (const key of ['og:title', 'og:description', 'og:image']) {
    assert.equal(metaContent(html, key), metaContent(template, key), key)
  }
})

test('틀에서 바꿀 자리를 찾지 못하면 빌드를 멈추도록 실패한다', () => {
  assert.throws(() => fillPublicPage('<html></html>', findPublicPage('/'), '<h1>홈</h1>'), /root/)
  assert.throws(() => fillAppShell(template.replace('name="robots"', 'name="bots"')), /robots/)
})

test('사이트맵에는 공개 화면이 모두, 그것만 있다', () => {
  const urls = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1])

  assert.deepEqual(urls, PUBLIC_PAGES.map((page) => page.url))
})

test('조회·결과·관리 화면은 공개 화면이 아니다', () => {
  for (const path of ['/search', '/result', '/dashboard', '/admin', '/privacy', '/guide.html']) {
    assert.equal(findPublicPage(path), undefined, path)
  }
})
