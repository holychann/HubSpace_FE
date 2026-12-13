import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryRouter } from 'react-router-dom'
import { isConsentQueryCleanup, shouldBlockFormCreateLeave } from './formCreateLeave.js'

const at = (pathname, search = '') => ({ pathname, search, hash: '' })

test('Google 권한 화면에서 돌아와 쿼리만 지우는 이동은 입력값이 있어도 막지 않는다', () => {
  for (const status of ['success', 'denied']) {
    const navigation = {
      currentLocation: at('/newform', `?googleConsent=${status}`),
      nextLocation: at('/newform'),
    }

    assert.equal(isConsentQueryCleanup(navigation), true)
    assert.equal(shouldBlockFormCreateLeave({ hasChanges: true, ...navigation }), false)
  }
})

test('쿼리를 지우기 전이라도 다른 화면으로의 이동은 막는다', () => {
  const navigation = {
    currentLocation: at('/newform', '?googleConsent=success'),
    nextLocation: at('/dashboard'),
  }

  assert.equal(isConsentQueryCleanup(navigation), false)
  assert.equal(shouldBlockFormCreateLeave({ hasChanges: true, ...navigation }), true)
})

test('입력값이 있으면 다른 화면으로의 이동을 막고, 없거나 스스로 떠나는 중이면 막지 않는다', () => {
  const navigation = { currentLocation: at('/newform'), nextLocation: at('/dashboard') }

  assert.equal(shouldBlockFormCreateLeave({ hasChanges: true, ...navigation }), true)
  assert.equal(shouldBlockFormCreateLeave({ hasChanges: false, ...navigation }), false)
  // 생성 성공 뒤 대시보드로 옮길 때
  assert.equal(shouldBlockFormCreateLeave({ hasChanges: true, allowLeave: true, ...navigation }), false)
})

test('권한 쿼리와 상관없는 같은 화면 안의 주소 변경은 공통 규칙을 따른다', () => {
  const navigation = { currentLocation: at('/newform'), nextLocation: at('/newform', '?step=2') }

  assert.equal(isConsentQueryCleanup(navigation), false)
  assert.equal(shouldBlockFormCreateLeave({ hasChanges: true, ...navigation }), true)
})

// useBlocker 가 하는 것처럼 라우터에 판단 함수를 등록해, 실제 라우터가 넘기는 위치 값으로 확인한다.
test('라우터에서 navigate(/newform, replace) 로 쿼리를 지워도 멈추지 않고, 대시보드 이동은 멈춘다', async () => {
  const router = createMemoryRouter([{ path: '/newform' }, { path: '/dashboard' }], {
    initialEntries: ['/newform?googleConsent=success'],
  })
  const blockerKey = 'form-create-leave'
  router.getBlocker(blockerKey, ({ currentLocation, nextLocation }) =>
    shouldBlockFormCreateLeave({ hasChanges: true, currentLocation, nextLocation }),
  )
  // 멈춘 적이 없으면 라우터 상태에 항목이 없다(useBlocker 는 이때 unblocked 로 본다).
  const blockerState = () => router.state.blockers.get(blockerKey)?.state ?? 'unblocked'

  await router.navigate('/newform', { replace: true })

  assert.equal(router.state.location.pathname, '/newform')
  assert.equal(router.state.location.search, '')
  assert.equal(blockerState(), 'unblocked')

  await router.navigate('/dashboard')

  assert.equal(router.state.location.pathname, '/newform')
  assert.equal(blockerState(), 'blocked')

  router.dispose()
})
