import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { hasAdminDarkDesign } from './homeTheme.js'

const DARK_PATHS = [
  '/dashboard',
  '/dashboard/closed',
  '/newcsv',
  '/newform',
  '/newsheet',
  '/editcsv/812',
  '/editform/812',
  '/editsheet/812',
  '/admin',
  '/admin/events',
]
const LIGHT_PATHS = ['/newsheets', '/editsheet', '/editsheets/812', '/login', '/administrator']

test('시트로 만들기와 시트 상세정보에도 다크 테마를 쓴다', () => {
  for (const path of DARK_PATHS) assert.equal(hasAdminDarkDesign(path), true, path)
  for (const path of LIGHT_PATHS) assert.equal(hasAdminDarkDesign(path), false, path)
})

// 두 목록이 어긋나면 화면 코드를 받기 전과 뒤의 바탕색이 달라 첫 화면이 깜빡인다.
test('index.html 의 첫 화면 스크립트도 같은 주소를 어둡게 칠한다', () => {
  const html = readFileSync(new URL('../../../../index.html', import.meta.url), 'utf8')
  const script = html.match(/<script>((?:(?!<\/script>)[\s\S])*darkPaths[\s\S]*?)<\/script>/)[1]
  const paintsDark = (pathname) => {
    const style = {}
    new Function('location', 'localStorage', 'document', script)(
      { pathname },
      { getItem: () => 'dark' },
      { documentElement: { style } },
    )
    return style.colorScheme === 'dark'
  }

  for (const path of DARK_PATHS) assert.equal(paintsDark(path), true, path)
  for (const path of LIGHT_PATHS) assert.equal(paintsDark(path), false, path)
})
