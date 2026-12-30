import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getEditState, toSubmitError } from '../../csvDetailPage/utils/fileEventEdit.js'
import { getFormBlockedReason } from './formEventEdit.js'

const formEvent = {
  id: 'preview-form-001',
  eventTitle: '겨울 세미나 신청',
  eventType: 'FORM',
  isActive: true,
  searchColumns: ['이름', '학번'],
  displayColumns: [],
}

test('활성 FORM 이벤트만 수정할 수 있고 FILE·종료 이벤트는 차단한다', () => {
  assert.equal(getFormBlockedReason(formEvent), null)
  for (const eventType of ['FILE', undefined, null, 'form']) {
    assert.match(getFormBlockedReason({ ...formEvent, eventType }), /Google Form으로 만든 페이지/, String(eventType))
  }
  for (const isActive of [false, undefined, null, 'true']) {
    assert.match(getFormBlockedReason({ ...formEvent, isActive }), /종료된 페이지/, String(isActive))
  }
})

// FORM 화면은 파일 교체 없이 FILE 화면의 편집 상태 계산을 그대로 쓴다.
test('이름을 바꾸지 않으면 저장할 수 없고 이탈도 막지 않는다', () => {
  for (const state of [
    getEditState({ event: formEvent }),
    getEditState({ event: formEvent, isEditingTitle: true, titleInput: '  겨울 세미나 신청  ' }),
  ]) {
    assert.equal(state.canSubmit, false)
    assert.equal(state.hasChanges, false)
    assert.equal(state.submitHint, null)
  }
})

test('이름을 바꾸면 확인 모달 없이 저장할 수 있고, 확인을 누르기 전 입력값도 저장 대상이 된다', () => {
  const confirmed = getEditState({ event: formEvent, editedTitle: '봄 세미나 신청' })
  assert.equal(confirmed.canSubmit, true)
  assert.equal(confirmed.requiresConfirm, false)

  const typing = getEditState({ event: formEvent, isEditingTitle: true, titleInput: '  봄 세미나 신청  ' })
  assert.equal(typing.canSubmit, true)
  assert.equal(typing.hasChanges, true)
  assert.equal(typing.effectiveTitle, '봄 세미나 신청')
})

test('이름을 비우거나 저장·새로고침 중이면 저장할 수 없다', () => {
  const empty = getEditState({ event: formEvent, isEditingTitle: true, titleInput: '   ' })
  assert.equal(empty.canSubmit, false)
  assert.equal(empty.submitHint, '페이지 이름을 입력해주세요.')
  for (const flag of ['isSubmitting', 'isRefreshing']) {
    assert.equal(getEditState({ event: formEvent, editedTitle: '봄 세미나 신청', [flag]: true }).canSubmit, false, flag)
  }
})

test('이름 저장 실패는 서버 문구를 보여주고, 응답을 받지 못했으면 최신 정보를 불러오게 한다', () => {
  const rejected = toSubmitError({
    isAxiosError: true,
    response: { status: 404, data: { error: { errorMessage: '이벤트를 찾을 수 없습니다.' } } },
  })
  assert.deepEqual(rejected, { needsRefresh: false, message: '이벤트를 찾을 수 없습니다.' })

  const lost = toSubmitError({ isAxiosError: true, message: 'Network Error' })
  assert.equal(lost.needsRefresh, true)
  assert.match(lost.message, /이름이 수정되었는지 확인할 수 없습니다/)

  // Nginx 가 끊은 504 도 서버에서는 바뀌었을 수 있다.
  const gatewayTimeout = {
    isAxiosError: true,
    message: 'Request failed with status code 504',
    response: { status: 504 },
  }
  assert.deepEqual(toSubmitError(gatewayTimeout), lost)
})
