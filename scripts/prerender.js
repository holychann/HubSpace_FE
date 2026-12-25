// vite build 다음에 실행한다(package.json 의 build). 공개 화면을 HTML 로 미리 그려 dist 에 쓴다.
// JavaScript 를 실행하지 않는 크롤러도 글을 읽을 수 있게 하는 일이다. 어느 주소가 어느 파일을 받는지는 Amplify 규칙이 정한다.
import { Buffer } from 'node:buffer'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'
import { PUBLIC_PAGES } from '../src/components/seo/publicPages.js'
import { fillAppShell, fillPublicPage } from '../src/prerender/pageHtml.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const distDir = join(root, 'dist')
// 묶음이 react 등을 node_modules 에서 찾을 수 있게 그 안에 둔다.
const bundleDir = join(root, 'node_modules/.prerender')

const fail = (message) => {
  throw new Error(`프리렌더링 실패: ${message}`)
}

// 화면 코드가 읽는 브라우저 기능만 흉내 낸다. 로그인하지 않은 라이트 테마 방문자로 그린다.
// document 는 두지 않는다. 있으면 라이브러리가 진짜 브라우저로 여긴다.
// IntersectionObserver 도 두지 않는다. 없으면 화면이 등장 애니메이션 없이 완성된 상태로 그려진다.
const installBrowserStub = () => {
  const localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const globals = { localStorage, window: { localStorage, matchMedia, addEventListener() {}, removeEventListener() {} } }
  // Node 20 에는 navigator 가 없다.
  if (!globalThis.navigator) globals.navigator = {}
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  }
}

const loadRenderer = async () => {
  await build({
    root,
    logLevel: 'warn',
    build: {
      ssr: 'src/prerender/renderPublicPage.jsx',
      outDir: bundleDir,
      emptyOutDir: true,
      copyPublicDir: false,
      rollupOptions: { output: { entryFileNames: 'render.js' } },
    },
  })
  installBrowserStub()
  return import(pathToFileURL(join(bundleDir, 'render.js')).href)
}

// 숨기는 규칙이 없으면 앱이 켜지기 전에 라이트 테마 화면이 번쩍 보인다.
const assertHiddenUntilReady = (className) => {
  const assetsDir = join(distDir, 'assets')
  const rule = new RegExp(`\\.${className}\\[data-font-status=["']?loading["']?\\]\\{visibility:hidden`)
  const hasRule = readdirSync(assetsDir)
    .filter((name) => name.endsWith('.css'))
    .some((name) => rule.test(readFileSync(join(assetsDir, name), 'utf8')))
  if (!hasRule) fail(`dist 의 CSS 에 .${className} 를 숨기는 규칙이 없습니다.`)
}

const assertBody = (path, bodyHtml) => {
  if (!bodyHtml.includes('<h1')) fail(`${path} 의 본문에 제목(h1)이 없습니다.`)
  // 서버용 묶음과 브라우저용 묶음의 파일 이름이 어긋나면 없는 그림을 부르게 된다.
  for (const [, asset] of bodyHtml.matchAll(/"(\/assets\/[^"]+)"/g)) {
    if (!existsSync(join(distDir, asset))) fail(`${path} 가 dist 에 없는 ${asset} 을 부릅니다.`)
  }
}

const template = readFileSync(join(distDir, 'index.html'), 'utf8')
const { appClassName, renderPublicPage } = await loadRenderer()
assertHiddenUntilReady(appClassName)

const files = PUBLIC_PAGES.map((page) => {
  const bodyHtml = renderPublicPage(page.path)
  assertBody(page.path, bodyHtml)
  return [page.file, fillPublicPage(template, page, bodyHtml)]
})
files.push(['app.html', fillAppShell(template)])

// 모두 만든 뒤에 쓴다. 도중에 실패하면 dist 를 건드리지 않는다.
for (const [name, html] of files) {
  writeFileSync(join(distDir, name), html)
  console.log(`dist/${name}  ${(Buffer.byteLength(html) / 1024).toFixed(1)} kB`)
}
rmSync(bundleDir, { recursive: true, force: true })
