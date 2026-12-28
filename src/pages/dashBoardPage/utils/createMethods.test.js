import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { CREATE_METHODS } from './createMethods.js'

test('생성 방식은 구글 폼, 스프레드시트, 파일 순으로 셋이다', () => {
  assert.deepEqual(
    CREATE_METHODS.map(({ path, title }) => [path, title]),
    [
      ['/newform', 'Google Form으로 만들기'],
      ['/newsheet', 'Google 스프레드시트로 만들기'],
      ['/newcsv', '파일로 만들기'],
    ],
  )
})

test('새 이벤트 메뉴의 선택지도 경로와 순서가 같다', () => {
  // JSX 는 node --test 로 부를 수 없어 글자로 읽는다.
  const modal = readFileSync(new URL('../component/EventCreateModal.jsx', import.meta.url), 'utf8')
  assert.deepEqual(
    [...modal.matchAll(/handleCreate\('([^']+)'\)/g)].map(([, path]) => path),
    CREATE_METHODS.map(({ path }) => path),
  )
})
