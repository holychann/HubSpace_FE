import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { ADMIN_WITHDRAW_TIMEOUT_MS, isTimeoutError } from '../apis/requestTimeout.js'
import {
  getServiceAdminPreview,
  postServiceAdminPreview,
  PREVIEW_MEMBER_IDS,
} from './localPreviewServiceAdmin.js'

const get = (url) => getServiceAdminPreview(url, { delayMs: 0 })
const getData = async (url) => {
  const body = await get(url)
  assert.equal(body.success, true)
  return body.data
}
const post = (id, action, body = { reason: '약관 위반' }) =>
  postServiceAdminPreview(`/v1/admin/members/${id}/${action}`, body, {}, { delayMs: 0 })
const getMember = (id) => getData(`/v1/admin/members/${id}`)
const withdrawBody = async (id) => ({ reason: '본인 요청 · 이메일', email: (await getMember(id)).email })
const keys = (value) => Object.keys(value).sort()

const PAGE_KEYS = ['content', 'counts', 'page', 'size', 'totalElements', 'totalPages']
const LOG_KEYS = [
  'action',
  'admin',
  'createdAt',
  'id',
  'newResponseCount',
  'reason',
  'result',
  'syncErrorCode',
  'target',
]

test('회원 목록은 계약과 같은 필드를 최신순으로 20개씩 돌려준다', async () => {
  const data = await getData('/v1/admin/members')
  assert.deepEqual(keys(data), PAGE_KEYS)
  assert.deepEqual(keys(data.counts), ['all', 'locked'])
  assert.equal(data.content.length, 20)
  assert.equal(data.totalElements, data.counts.all)
  assert.equal(data.totalPages, Math.ceil(data.totalElements / 20))
  assert.ok(data.totalPages >= 3)
  for (const member of data.content) {
    assert.deepEqual(keys(member), [
      'activePageCount',
      'createdAt',
      'email',
      'googleFormPermission',
      'id',
      'isAdmin',
      'nickname',
      'status',
      'totalPageCount',
    ])
  }
  const ids = data.content.map((member) => member.id)
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
})

test('쿼리가 붙은 주소에서 탭·검색어·페이지를 실제로 적용한다', async () => {
  const all = await getData('/v1/admin/members?page=0')
  const second = await getData('/v1/admin/members?page=1')
  assert.equal(second.page, 1)
  assert.notEqual(second.content[0].id, all.content[0].id)

  const locked = await getData('/v1/admin/members?status=LOCKED&page=0')
  assert.equal(locked.totalElements, locked.counts.locked)
  assert.equal(locked.counts.all, all.counts.all)
  assert.ok(locked.content.every((member) => member.status === 'LOCKED'))

  // 탭 숫자는 검색어를 적용한 뒤의 개수다.
  const { nickname } = all.content.find((member) => member.nickname && member.status === 'NORMAL')
  const found = await getData(`/v1/admin/members?${new URLSearchParams({ q: ` ${nickname} ` })}`)
  assert.ok(found.totalElements >= 1 && found.totalElements < all.totalElements)
  assert.equal(found.counts.all, found.totalElements)

  const byEmail = await getData('/v1/admin/members?q=EXAMPLE.com')
  assert.ok(byEmail.totalElements > 0)
  const none = await getData('/v1/admin/members?q=%25')
  assert.deepEqual([none.content.length, none.totalElements, none.totalPages], [0, 0, 0])
})

test('범위를 넘은 페이지는 빈 목록과 원래 개수를 돌려준다', async () => {
  const data = await getData('/v1/admin/members?page=99')
  assert.deepEqual(data.content, [])
  assert.equal(data.page, 99)
  assert.ok(data.totalElements > 0)
})

test('회원 상세는 계약과 같은 필드를 돌려준다', async () => {
  const member = await getMember(PREVIEW_MEMBER_IDS.manyPages)
  assert.deepEqual(keys(member), [
    'activePageCount',
    'createdAt',
    'email',
    'googleFormPermission',
    'id',
    'isAdmin',
    'logs',
    'nickname',
    'pages',
    'status',
    'storedRowCount',
    'totalPageCount',
    'withdrawInProgress',
  ])
  assert.deepEqual(keys(member.pages[0]), [
    'activeUntil',
    'closedAt',
    'count',
    'createdAt',
    'id',
    'status',
    'title',
    'type',
    'viewCount',
  ])
  // 서버는 최신 100개까지만 넣는다.
  assert.equal(member.pages.length, 100)
  assert.ok(member.totalPageCount > 100)
  assert.equal(typeof member.pages[0].id, 'string')
})

test('회원의 페이지 수는 상세의 페이지와 맞고, 종료일이 없는 페이지도 있다', async () => {
  const member = await getMember(PREVIEW_MEMBER_IDS.normal)
  assert.equal(member.pages.length, member.totalPageCount)
  assert.equal(member.pages.filter((page) => page.status === 'ACTIVE').length, member.activePageCount)
  assert.ok(member.pages.some((page) => page.status === 'ACTIVE' && page.activeUntil === null))
  assert.ok(member.pages.some((page) => page.status === 'CLOSED' && page.closedAt === null))
  assert.ok(member.pages.some((page) => page.status === 'ACTIVE' && page.activeUntil !== null))
})

test('저장된 명단과 응답은 진행 중이거나 35일 안에 종료한 페이지만 더한다', async () => {
  // 진행 중 86 + 19일 전 종료 123 + 28일 전 종료 160
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.locked)).storedRowCount, 369)
  // 진행 중 86 + 0 + 160. 37일 전에 종료한 197 과 종료일이 없는 옛 페이지의 234 는 더하지 않는다.
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.normal)).storedRowCount, 246)
})

test('정해 둔 회원마다 보여 줄 상태를 갖는다', async () => {
  const ids = PREVIEW_MEMBER_IDS
  assert.equal((await getMember(ids.locked)).status, 'LOCKED')
  assert.equal((await getMember(ids.admin)).isAdmin, true)
  assert.equal((await getMember(ids.noNickname)).nickname, null)
  assert.equal((await getMember(ids.noEmail)).email, null)
  const withdrawing = await getMember(ids.withdrawing)
  assert.equal(withdrawing.withdrawInProgress, true)
  assert.equal(withdrawing.status, 'LOCKED')
  assert.equal(withdrawing.logs[0].result, 'IN_PROGRESS')
  assert.deepEqual((await getMember(ids.normal)).logs, [])
})

test('없는 회원은 HTTP 200 의 USER-404 로 돌려준다', async () => {
  for (const response of [await get('/v1/admin/members/999999'), await post(999999, 'lock')]) {
    assert.equal(response.success, false)
    assert.equal(response.error.errorCode, 'USER-404')
  }
})

test('정지·해제·탈퇴는 성공을 돌려주지만 데이터를 바꾸지 않는다', async () => {
  const { normal, locked } = PREVIEW_MEMBER_IDS
  assert.deepEqual(await post(normal, 'lock'), { success: true })
  assert.equal((await getMember(normal)).status, 'NORMAL')
  assert.deepEqual(await post(locked, 'unlock'), { success: true })
  assert.deepEqual(await post(normal, 'withdraw', await withdrawBody(normal)), {
    success: true,
    data: { memberId: normal, state: 'COMPLETED' },
  })
})

test('조치 결과는 회원마다 정해져 있다', async () => {
  const ids = PREVIEW_MEMBER_IDS
  const codeOf = async (id, action, body) => (await post(id, action, body)).error?.errorCode

  assert.equal(await codeOf(ids.admin, 'lock'), 'ADMIN-403')
  assert.equal(await codeOf(ids.admin, 'withdraw', await withdrawBody(ids.admin)), 'ADMIN-403')
  assert.equal(await codeOf(ids.conflict, 'lock'), 'ADMIN-409')
  assert.equal(await codeOf(ids.withdrawing, 'unlock'), 'ADMIN-409')
  assert.equal(await codeOf(ids.withdrawing, 'withdraw', await withdrawBody(ids.withdrawing)), 'ADMIN-500')
  // 화면을 연 뒤 회원의 이메일이 바뀌어, 화면에 보이는 이메일을 입력해도 서버와 다르다.
  assert.equal(await codeOf(ids.emailChanged, 'withdraw', await withdrawBody(ids.emailChanged)), 'ADMIN-422')
  assert.equal(await codeOf(ids.normal, 'withdraw', { reason: '본인 요청', email: 'other@example.com' }), 'ADMIN-422')
})

test('사유가 비면 실제 서버처럼 HTTP 400 으로 거절한다', async () => {
  await assert.rejects(post(PREVIEW_MEMBER_IDS.normal, 'lock', { reason: '  ' }), (error) => {
    assert.equal(error.response.status, 400)
    assert.equal(error.response.data.errorCode, 'ADMIN-400')
    return true
  })
})

test('응답이 70초 걸리는 회원은 요청의 제한 시간에 시간 초과로 끝난다', async () => {
  const id = PREVIEW_MEMBER_IDS.slow
  const body = await withdrawBody(id)
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    let failure = null
    const request = postServiceAdminPreview(`/v1/admin/members/${id}/withdraw`, body, {
      timeout: ADMIN_WITHDRAW_TIMEOUT_MS,
    }).catch((error) => {
      failure = error
    })
    mock.timers.tick(ADMIN_WITHDRAW_TIMEOUT_MS - 1)
    await Promise.resolve()
    assert.equal(failure, null)
    mock.timers.tick(1)
    await request
    assert.equal(isTimeoutError(failure), true)
  } finally {
    mock.timers.reset()
  }
})

test('작업 기록은 탭을 적용하고, 개수는 탭과 관계없이 돌려준다', async () => {
  const all = await getData('/v1/admin/logs?page=0')
  assert.deepEqual(keys(all), PAGE_KEYS)
  assert.deepEqual(keys(all.counts), ['all', 'close', 'lock', 'sync', 'withdraw'])
  for (const log of all.content) assert.deepEqual(keys(log), LOG_KEYS)

  const lock = await getData('/v1/admin/logs?action=LOCK')
  assert.deepEqual(lock.counts, all.counts)
  assert.equal(lock.totalElements, all.counts.lock)
  assert.deepEqual(new Set(lock.content.map((log) => log.action)), new Set(['MEMBER_LOCK', 'MEMBER_UNLOCK']))

  const withdraw = await getData('/v1/admin/logs?action=WITHDRAW')
  assert.ok(withdraw.content.every((log) => log.action === 'MEMBER_WITHDRAW'))
})

test('작업 기록에 화면이 견뎌야 할 경우가 모두 있다', async () => {
  const { content: logs } = await getData('/v1/admin/logs')
  assert.ok(logs.some((log) => log.target.type === 'MEMBER' && !log.target.exists), '탈퇴한 회원')
  assert.ok(logs.some((log) => log.action === 'MEMBER_WITHDRAW' && log.result === 'IN_PROGRESS'), '진행 중 탈퇴')
  assert.ok(logs.some((log) => !log.admin.exists && log.admin.nickname === null), '없는 관리자')
  assert.ok(logs.some((log) => log.target.type === 'PAGE' && log.target.exists), '조회 페이지')
  assert.ok(logs.some((log) => log.target.type === 'PAGE' && !log.target.exists), '삭제된 조회 페이지')
  assert.ok(logs.some((log) => log.target.exists && log.target.name === null), '닉네임이 없는 회원')
  const known = ['MEMBER_LOCK', 'MEMBER_UNLOCK', 'MEMBER_WITHDRAW', 'PAGE_CLOSE', 'PAGE_SYNC']
  assert.ok(logs.some((log) => !known.includes(log.action)), '모르는 작업')
})

test('이메일은 모두 example.com 이다', async () => {
  const { totalPages } = await getData('/v1/admin/members')
  for (let page = 0; page < totalPages; page += 1) {
    for (const { email } of (await getData(`/v1/admin/members?page=${page}`)).content) {
      if (email !== null) assert.match(email, /@example\.com$/)
    }
  }
})

test('돌려준 값을 바꿔도 다음 응답에 영향을 주지 않는다', async () => {
  const id = PREVIEW_MEMBER_IDS.normal
  const first = await getMember(id)
  first.pages[0].title = '변경'
  first.nickname = '변경'
  const second = await getMember(id)
  assert.notEqual(second.pages[0].title, '변경')
  assert.notEqual(second.nickname, '변경')
})

test('모르는 주소는 거절한다', async () => {
  await assert.rejects(get('/v1/admin/pages'), /로컬 미리보기 응답이 없는 요청/)
  await assert.rejects(post(1, 'delete'), /로컬 미리보기 응답이 없는 요청/)
})
