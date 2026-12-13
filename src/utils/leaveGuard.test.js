import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  resetAllowLeaveOnPageShow,
  shouldBlockNavigation,
  warnBeforeUnload,
} from './leaveGuard.js'

const createUnloadEvent = () => {
  const event = {
    defaultPrevented: false,
    returnValue: undefined,
    preventDefault() {
      event.defaultPrevented = true
    },
  }
  return event
}

test('저장하지 않은 변경 사항이 있을 때만 다른 주소로의 이동을 막는다', () => {
  const currentLocation = { pathname: '/editcsv/preview-file-002', search: '', hash: '' }
  const dashboardLocation = { pathname: '/dashboard', search: '', hash: '' }

  assert.equal(
    shouldBlockNavigation({ hasChanges: true, currentLocation, nextLocation: dashboardLocation }),
    true,
  )
  assert.equal(
    shouldBlockNavigation({ hasChanges: false, currentLocation, nextLocation: dashboardLocation }),
    false,
  )
  assert.equal(
    shouldBlockNavigation({
      hasChanges: true,
      allowLeave: true,
      currentLocation,
      nextLocation: dashboardLocation,
    }),
    false,
  )
  assert.equal(
    shouldBlockNavigation({ hasChanges: true, currentLocation, nextLocation: { ...currentLocation } }),
    false,
  )
})

test('새로고침·탭 닫기 직전에는 브라우저 확인창을 띄운다', () => {
  const event = createUnloadEvent()

  warnBeforeUnload(event, { allowLeave: false })

  assert.equal(event.defaultPrevented, true)
  assert.equal(event.returnValue, '')
})

test('화면이 스스로 떠나는 중이면 브라우저 확인창을 띄우지 않는다', () => {
  const event = createUnloadEvent()

  warnBeforeUnload(event, { allowLeave: true })

  assert.equal(event.defaultPrevented, false)
  assert.equal(event.returnValue, undefined)
})

test('bfcache(persisted)로 복귀하면 꺼 두었던 이탈 보호를 다시 켠다', () => {
  const allowLeaveRef = { current: true }

  resetAllowLeaveOnPageShow({ persisted: false }, allowLeaveRef)
  assert.equal(allowLeaveRef.current, true)

  resetAllowLeaveOnPageShow({ persisted: true }, allowLeaveRef)
  assert.equal(allowLeaveRef.current, false)
})
