import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getSyncErrorBanner, getSyncErrorReason, getSyncErrorShortLabel } from './syncError.js'

const UNKNOWN_CODES = ['SOMETHING_NEW', null, undefined, '', 'constructor']

test('멈춘 이유는 계약 8.1절의 문구 두 줄이다', () => {
  assert.deepEqual(getSyncErrorReason('GOOGLE_PERMISSION'), {
    reason: '구글 권한이 해제됐어요',
    hint: '회원이 권한을 다시 허용해야 해요',
  })
  assert.deepEqual(getSyncErrorReason('FORM_NOT_FOUND'), {
    reason: '구글 폼이 삭제됐어요',
    hint: '영구 삭제된 폼은 되살릴 수 없어요',
  })
  assert.deepEqual(getSyncErrorReason('GOOGLE_UNAVAILABLE'), {
    reason: '구글 서버가 응답하지 않아요',
    hint: '자동으로 다시 시도하고 있어요',
  })
  assert.deepEqual(getSyncErrorReason('INTERNAL'), {
    reason: '응답을 저장하지 못했어요',
    hint: '자동으로 다시 시도하고 있어요',
  })
})

test('짧은 문구는 계약 8.1절과 같고, 모르는 종류면 없다', () => {
  assert.equal(getSyncErrorShortLabel('GOOGLE_PERMISSION'), '구글 권한 해제')
  assert.equal(getSyncErrorShortLabel('FORM_NOT_FOUND'), '구글 폼 삭제')
  assert.equal(getSyncErrorShortLabel('GOOGLE_UNAVAILABLE'), '구글 서버 응답 없음')
  assert.equal(getSyncErrorShortLabel('INTERNAL'), '응답 저장 실패')
  for (const code of UNKNOWN_CODES) assert.equal(getSyncErrorShortLabel(code), null)
})

test('배너는 회원이 풀어야 하는 오류와 저절로 다시 시도하는 오류를 다르게 안내한다', () => {
  const textOf = (code) => {
    const { title, hint, more } = getSyncErrorBanner(code)
    return [title, [hint, more].filter(Boolean).join(' ')]
  }
  assert.deepEqual(textOf('GOOGLE_PERMISSION'), [
    '구글 권한이 해제돼 응답을 가져오지 못하고 있어요',
    '회원이 권한을 다시 허용해야 해요. 그 전에는 지금 동기화해도 같은 이유로 실패해요.',
  ])
  assert.deepEqual(textOf('FORM_NOT_FOUND'), [
    '구글 폼이 삭제돼 응답을 가져오지 못하고 있어요',
    '영구 삭제된 폼은 되살릴 수 없어 새 응답을 더 가져올 수 없어요. 이미 가져온 응답은 계속 조회할 수 있고, 필요 없으면 강제 종료해 주세요.',
  ])
  assert.deepEqual(textOf('GOOGLE_UNAVAILABLE'), [
    '구글 서버가 응답하지 않아 응답을 가져오지 못하고 있어요',
    '자동으로 다시 시도하고 있어요. 지금 바로 다시 시도해 볼 수 있어요.',
  ])
  assert.deepEqual(textOf('INTERNAL'), [
    '응답을 저장하지 못하고 있어요',
    '자동으로 다시 시도하고 있어요. 지금 바로 다시 시도해 볼 수 있어요.',
  ])
})

test('모르는 종류의 오류도 이유와 배너를 비우지 않는다', () => {
  for (const code of UNKNOWN_CODES) {
    assert.deepEqual(getSyncErrorReason(code), {
      reason: '동기화에 실패했어요',
      hint: '잠시 후 다시 시도해 주세요',
    })
    assert.deepEqual(getSyncErrorBanner(code), {
      title: '응답을 가져오지 못하고 있어요',
      hint: '자동으로 다시 시도하고 있어요.',
      more: null,
    })
  }
})
