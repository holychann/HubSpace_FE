import assert from 'node:assert/strict'
import test from 'node:test'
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
