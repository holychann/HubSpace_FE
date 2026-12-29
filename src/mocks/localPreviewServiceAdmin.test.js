import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADMIN_SYNC_TIMEOUT_MS,
  ADMIN_WITHDRAW_TIMEOUT_MS,
  DEFAULT_TIMEOUT_MS,
  isTimeoutError,
} from '../apis/requestTimeout.js'
import { formatElapsed, formatNextPolling } from '../pages/serviceAdminPage/utils/serviceAdminFormat.js'
import { getRemainingDays, parseLocalDate } from '../utils/eventExpiration.js'
import {
  getServiceAdminPreview,
  postServiceAdminPreview,
  PREVIEW_MEMBER_IDS,
  PREVIEW_PAGE_IDS,
} from './localPreviewServiceAdmin.js'

const get = (url) => getServiceAdminPreview(url, { delayMs: 0 })
const getData = async (url) => {
  const body = await get(url)
  assert.equal(body.success, true)
  return body.data
}
const post = (id, action, body = { reason: '약관 위반' }) =>
  postServiceAdminPreview(`/v1/admin/members/${id}/${action}`, body, {}, { delayMs: 0 })
const close = (id, body = { reason: '신고 접수' }) =>
  postServiceAdminPreview(`/v1/admin/pages/${id}/close`, body, {}, { delayMs: 0 })
const sync = (id, config = {}) =>
  postServiceAdminPreview(`/v1/admin/pages/${id}/sync`, undefined, config, { delayMs: 0 })
const getPage = (id) => getData(`/v1/admin/pages/${id}`)
const getPages = (query) => getData(`/v1/admin/pages?${new URLSearchParams(query)}`)
// 탭의 첫 페이지부터 마지막 페이지까지 이어 붙인 목록
const getAllPages = async (status) => {
  const { totalPages } = await getPages({ status })
  const lists = Array.from({ length: totalPages }, (_, page) => getPages({ status, page }))
  return (await Promise.all(lists)).flatMap(({ content }) => content)
}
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
    'deletedAt',
    'id',
    'status',
    'syncIssue',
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

test('저장된 명단과 응답은 진행 중이거나 35일 안에 종료하거나 삭제한 페이지만 더한다', async () => {
  // 진행 중 86 + 6일 전 종료 123 + 28일 전 종료 160
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.locked)).storedRowCount, 369)
  // 진행 중 86 + 0 + 160. 37일 전에 종료한 197 과 종료일이 없는 옛 페이지의 234 는 더하지 않는다.
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.normal)).storedRowCount, 246)
  // 진행 중 86 + 2일 전 삭제 123 + 8일 전 삭제 160 + 종료한 지 35일이 지났지만 20일 전에 삭제한 271.
  // 40일 전에 삭제한 197 과 57일 전에 종료한 234 는 더하지 않는다.
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.deletedPages)).storedRowCount, 640)
})

test('회원의 페이지 수에는 삭제된 페이지가 들어가고, 진행 중 수와 구글 폼 권한에는 영향을 주지 않는다', async () => {
  const member = await getMember(PREVIEW_MEMBER_IDS.deletedPages)
  assert.deepEqual(
    member.pages.map((page) => page.status),
    ['ACTIVE', 'DELETED', 'DELETED', 'DELETED', 'CLOSED', 'DELETED'],
  )
  assert.deepEqual([member.totalPageCount, member.activePageCount], [6, 1])
  // 삭제된 페이지에 권한 오류가 남아 있어도 해제된 것으로 보지 않는다.
  assert.equal(member.googleFormPermission, 'GRANTED')
  const [summary] = (await getData(`/v1/admin/members?${new URLSearchParams({ q: member.email })}`)).content
  assert.deepEqual([summary.totalPageCount, summary.activePageCount], [6, 1])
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
  assert.ok(logs.some((log) => log.target.type === 'PAGE' && !log.target.exists), '없어진 조회 페이지')
  // 소프트 삭제된 페이지는 행이 남아 있어 제목이 보이고 상세로 이어진다.
  const softDeleted = logs.find((log) => log.target.id === PREVIEW_PAGE_IDS.softDeleted)
  assert.deepEqual(softDeleted.target, {
    type: 'PAGE',
    id: PREVIEW_PAGE_IDS.softDeleted,
    name: (await getPage(PREVIEW_PAGE_IDS.softDeleted)).title,
    exists: true,
  })
  assert.ok(logs.some((log) => log.target.exists && log.target.name === null), '닉네임이 없는 회원')
  const known = ['MEMBER_LOCK', 'MEMBER_UNLOCK', 'MEMBER_WITHDRAW', 'PAGE_CLOSE', 'PAGE_SYNC']
  assert.ok(logs.some((log) => !known.includes(log.action)), '모르는 작업')
})

const PAGE_SUMMARY_KEYS = [
  'activeUntil',
  'closedAt',
  'count',
  'createdAt',
  'deletedAt',
  'id',
  'owner',
  'status',
  'sync',
  'syncIssue',
  'title',
  'type',
  'viewCount',
]
const SYNC_KEYS = ['errorCode', 'failCount', 'lastPollingAt', 'nextPollingAt']

test('조회 페이지 목록은 4단계 계약의 필드를 20개씩 돌려준다', async () => {
  const data = await getPages({ page: 0 })
  assert.deepEqual(keys(data), PAGE_KEYS)
  assert.deepEqual(keys(data.counts), ['active', 'all', 'closed', 'deleted', 'issue'])
  assert.equal(data.content.length, 20)
  assert.equal(data.totalElements, data.counts.all)
  assert.equal(data.counts.all, data.counts.active + data.counts.closed + data.counts.deleted)
  for (const page of data.content) {
    assert.deepEqual(keys(page), PAGE_SUMMARY_KEYS)
    assert.deepEqual(keys(page.owner), ['email', 'id', 'nickname'])
    if (page.type === 'FORM') assert.deepEqual(keys(page.sync), SYNC_KEYS)
    else assert.equal(page.sync, null)
    assert.match(page.id, /^[0-9]{18}$/)
  }
})

test('조회 페이지 목록은 탭마다 생성일 최신순이고, 생성일이 같으면 ID 가 큰 것부터, 없으면 맨 뒤다', async () => {
  for (const status of ['', 'ACTIVE', 'ISSUE', 'CLOSED', 'DELETED']) {
    const listed = await getAllPages(status)
    assert.equal(new Set(listed.map(({ id }) => id)).size, (await getPages({ status })).totalElements)
    for (const [index, next] of listed.slice(1).entries()) {
      const previous = listed[index]
      const pair = `${status} ${previous.id} ${next.id}`
      // TSID 는 숫자로 정확히 담지 못해 글자로 견준다. 길이가 모두 같다.
      if (previous.createdAt === next.createdAt) assert.ok(previous.id > next.id, pair)
      else assert.ok(next.createdAt === null || previous.createdAt > next.createdAt, pair)
    }
  }

  // 위에서 견줄 경우가 모두 있다: 생성일이 같은 페이지, 그리고 ID 는 크지만 생성일이 없는 페이지 둘
  const all = await getAllPages('')
  const createdAts = all.map(({ createdAt }) => createdAt).filter((createdAt) => createdAt !== null)
  assert.ok(new Set(createdAts).size < createdAts.length)
  assert.deepEqual(
    all.slice(-2).map(({ id, createdAt }) => [id, createdAt]),
    [[PREVIEW_PAGE_IDS.noActiveUntil, null], [PREVIEW_PAGE_IDS.noClosedAt, null]],
  )
})

test('조회 페이지 목록의 탭은 상태로 거르고, 개수는 탭과 관계없이 돌려준다', async () => {
  const all = await getPages({})
  for (const [status, countKey] of [['ACTIVE', 'active'], ['CLOSED', 'closed'], ['DELETED', 'deleted']]) {
    const data = await getPages({ status })
    assert.ok(data.totalElements > 0)
    assert.ok(data.content.every((page) => page.status === status))
    assert.equal(data.totalElements, all.counts[countKey])
    assert.deepEqual(data.counts, all.counts)
  }
})

test('조회 페이지는 제목, 만든 회원의 닉네임과 이메일로 찾는다', async () => {
  const { title, owner } = await getPage(PREVIEW_PAGE_IDS.normal)
  for (const q of [title.slice(1, 5), ` ${owner.nickname} `, owner.email.toUpperCase()]) {
    const found = await getPages({ q })
    assert.ok(found.content.some((page) => page.id === PREVIEW_PAGE_IDS.normal), q)
    assert.equal(found.counts.all, found.totalElements)
  }
  assert.equal((await getPages({ q: '%' })).totalElements, 0)
})

test('조회 페이지는 전체 ID 와 eventId 가 든 주소로도 찾는다', async () => {
  const id = PREVIEW_PAGE_IDS.longTitle
  for (const q of [
    id,
    ` ${id} `,
    `https://listtofind.com/search?eventId=${id}`,
    `hubspacekw.com/search?eventId=${id}&from=kakao`,
    `https://listtofind.com/search?from=kakao&eventId=${id}`,
    `https://listtofind.com/search?eventId=${id}#top`,
    `조회 링크 eventId=${id}`,
    `안 열려요 https://listtofind.com/search?eventId=${id} 확인 부탁드려요`,
  ]) {
    assert.deepEqual((await getPages({ q })).content.map((page) => page.id), [id], q)
  }
  // 일부만 맞는 ID, 다른 이름의 값, 19자리를 넘는 숫자로는 찾지 않는다.
  for (const q of [
    id.slice(0, -1),
    `https://listtofind.com/search?id=${id}`,
    `https://listtofind.com/search?previous_eventId=${id}`,
    `${id}00`,
    `eventId=${id}00`,
    // 조회 화면이 여는 것과 같이 첫 eventId 의 값 전체를 읽는다. 뒤의 eventId, 다른 값과 '#' 뒤에 든 것은 보지 않는다.
    `https://listtofind.com/search?eventId=abc&eventId=${id}`,
    `https://listtofind.com/search?eventId=${id}abc`,
    `https://listtofind.com/login?next=/search?eventId=${id}`,
    `https://listtofind.com/search#eventId=${id}`,
  ]) {
    assert.equal((await getPages({ q })).totalElements, 0, q)
  }
  // 탭은 ID 로 찾은 결과에도 적용한다.
  const closed = await getPages({ q: id, status: 'CLOSED' })
  assert.deepEqual([closed.totalElements, closed.counts], [0, { all: 1, active: 1, issue: 1, closed: 0, deleted: 0 }])
  // 삭제된 페이지도 ID 로 찾는다.
  const deleted = await getPages({ q: PREVIEW_PAGE_IDS.softDeleted, status: 'DELETED' })
  assert.deepEqual([deleted.totalElements, deleted.counts], [1, { all: 1, active: 0, issue: 0, closed: 0, deleted: 1 }])
})

test('조회 페이지 상세는 4단계 계약의 필드를 돌려주고 목록·회원 상세와 값이 같다', async () => {
  const page = await getPage(PREVIEW_PAGE_IDS.normal)
  assert.deepEqual(keys(page), [...PAGE_SUMMARY_KEYS, 'logs', 'searchColumns'].sort())
  assert.ok(page.searchColumns.length > 0)

  const [summary] = (await getPages({ q: page.id })).content
  for (const key of PAGE_SUMMARY_KEYS) assert.deepEqual(summary[key], page[key])

  const member = await getMember(page.owner.id)
  assert.ok(member.pages.some(({ id, title }) => id === page.id && title === page.title))
})

test('조회 페이지에 화면이 견뎌야 할 경우가 모두 있다', async () => {
  const ids = PREVIEW_PAGE_IDS
  const noActiveUntil = await getPage(ids.noActiveUntil)
  assert.deepEqual([noActiveUntil.status, noActiveUntil.activeUntil], ['ACTIVE', null])
  const noClosedAt = await getPage(ids.noClosedAt)
  assert.deepEqual([noClosedAt.status, noClosedAt.closedAt], ['CLOSED', null])

  const endsToday = await getPage(ids.endsToday)
  // 미리보기의 날짜는 한국 날짜다. 기기의 오늘이 아니라 한국의 오늘과 견준다.
  const koreanToday = parseLocalDate((await getData('/v1/admin/stats')).today)
  assert.deepEqual([endsToday.status, getRemainingDays(endsToday.activeUntil, koreanToday)], ['ACTIVE', 0])
  const overdue = await getPage(ids.overdue)
  assert.equal(overdue.status, 'ACTIVE')
  assert.ok(getRemainingDays(overdue.activeUntil, koreanToday) < 0)

  assert.ok((await getPage(ids.longTitle)).title.length > 60)
  assert.deepEqual((await getPage(ids.noSearchColumns)).searchColumns, [])
  assert.equal((await getPage(ids.noOwnerNickname)).owner.nickname, null)

  const { content } = await getPages({ status: 'ACTIVE' })
  assert.deepEqual(new Set(content.map((page) => page.type)), new Set(['FILE', 'FORM']))
})

test('삭제된 페이지만 삭제한 시각이 있고, 동기화 오류가 남아 있어도 동기화 이상이 아니다', async () => {
  for (const page of await getAllPages('')) {
    assert.equal(page.deletedAt !== null, page.status === 'DELETED', page.id)
    if (page.status !== 'DELETED') continue
    assert.equal(page.syncIssue, false)
    assert.ok(page.createdAt < page.deletedAt, page.id)
    // 서버는 종료 시각이 없는 페이지를 삭제하면 삭제한 시각으로 채우므로 비어 있지 않다.
    assert.ok(page.closedAt !== null && page.closedAt <= page.deletedAt, page.id)
  }
  // 종료한 뒤 삭제한 페이지는 종료 시각이 앞서고 작업 기록이 있으며, 진행 중에 삭제한 페이지는 두 시각이 같다.
  const softDeleted = await getPage(PREVIEW_PAGE_IDS.softDeleted)
  assert.deepEqual([softDeleted.status, softDeleted.closedAt < softDeleted.deletedAt], ['DELETED', true])
  assert.deepEqual(softDeleted.logs.map((log) => log.action), ['PAGE_CLOSE'])
  const softDeletedActive = await getPage(PREVIEW_PAGE_IDS.softDeletedActive)
  assert.deepEqual([softDeletedActive.status, softDeletedActive.closedAt], ['DELETED', softDeletedActive.deletedAt])
  assert.deepEqual([softDeletedActive.type, softDeletedActive.sync.errorCode], ['FORM', 'GOOGLE_PERMISSION'])
})

test('동기화 이상 개수·탭·항목의 표시가 모두 같은 페이지를 가리킨다', async () => {
  const { count } = await getData('/v1/admin/issue-count')
  assert.ok(count > 0)
  const all = await getPages({})
  const issue = await getPages({ status: 'ISSUE' })
  assert.deepEqual(issue.counts, all.counts)
  assert.deepEqual([issue.totalElements, issue.counts.issue], [count, count])
  // 진행 중인 구글 폼 페이지의 일부다.
  assert.ok(issue.counts.issue < issue.counts.active)
  assert.ok(issue.content.every((page) => page.syncIssue && page.status === 'ACTIVE' && page.type === 'FORM'))

  const active = await getAllPages('ACTIVE')
  assert.equal(active.filter((page) => page.syncIssue).length, count)
})

test('동기화 이상에 화면이 견뎌야 할 경우가 모두 있다', async () => {
  const ids = PREVIEW_PAGE_IDS
  const { content } = await getPages({ status: 'ISSUE' })
  const codes = new Set(content.map((page) => page.sync.errorCode))
  for (const code of ['GOOGLE_PERMISSION', 'FORM_NOT_FOUND', 'GOOGLE_UNAVAILABLE', 'INTERNAL']) {
    assert.ok(codes.has(code), code)
  }
  assert.ok(codes.has('SOMETHING_NEW'), '모르는 오류')
  assert.ok(content.some((page) => page.owner.email === null), '이메일이 없는 회원')
  assert.ok(content.some((page) => page.owner.nickname === null), '닉네임이 없는 회원')

  const neverSynced = await getPage(ids.neverSynced)
  assert.equal(neverSynced.sync.lastPollingAt, null)
  assert.equal(formatNextPolling(neverSynced.sync.nextPollingAt), '곧')
  const recovers = await getPage(ids.recovers)
  assert.equal(formatElapsed(recovers.sync.lastPollingAt), '30분 전')
  assert.match(formatNextPolling(recovers.sync.nextPollingAt), /^\d{2}:\d{2}$/)

  // 구글 서버 오류는 한 번으로는 이상이 아니고, 종료한 페이지는 오류가 남아 있어도 이상이 아니다.
  const once = await getPage(ids.noActiveUntil)
  assert.deepEqual([once.sync.errorCode, once.syncIssue], ['GOOGLE_UNAVAILABLE', false])
  const closed = await getPage(ids.noClosedAt)
  assert.deepEqual([closed.sync.errorCode, closed.syncIssue], ['GOOGLE_PERMISSION', false])
})

test('구글 권한 오류로 멈춘 페이지가 있는 회원은 권한이 해제된 것으로 보이고, 상세의 페이지에도 이상이 붙는다', async () => {
  const revoked = await getMember(PREVIEW_MEMBER_IDS.revoked)
  assert.equal(revoked.googleFormPermission, 'REVOKED')
  assert.ok(revoked.pages.some((page) => page.syncIssue))
  assert.ok(revoked.pages.some((page) => page.status === 'ACTIVE' && !page.syncIssue))
  const [summary] = (await getData(`/v1/admin/members?${new URLSearchParams({ q: revoked.email })}`)).content
  assert.equal(summary.googleFormPermission, 'REVOKED')

  // 다른 이유로 멈췄거나 종료한 페이지에만 권한 오류가 남은 회원은 그대로다.
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.unavailable)).googleFormPermission, 'GRANTED')
  assert.equal((await getMember(PREVIEW_MEMBER_IDS.normal)).googleFormPermission, 'GRANTED')
})

test('지금 동기화는 본문 없이 받고, 가져오지 못한 것도 성공 응답으로 알린다', async () => {
  const ids = PREVIEW_PAGE_IDS
  const succeeded = (newResponseCount) => ({
    success: true,
    data: { synced: true, newResponseCount, errorCode: null, syncIssue: false },
  })
  assert.deepEqual(await sync(ids.normal), succeeded(3))
  assert.deepEqual(await sync(ids.recovers), succeeded(0))
  assert.deepEqual(await sync(ids.permission), {
    success: true,
    data: { synced: false, newResponseCount: null, errorCode: 'GOOGLE_PERMISSION', syncIssue: true },
  })
  // 데이터는 바꾸지 않는다.
  assert.equal((await getPage(ids.recovers)).syncIssue, true)
})

test('동기화를 시도하지 못하면 이유를 오류로 알린다', async () => {
  const ids = PREVIEW_PAGE_IDS
  const notSyncable = '진행 중인 구글 폼 조회 페이지에서만 동기화할 수 있습니다.'
  // 화면을 연 뒤 종료된 페이지, 파일 페이지, 종료한 구글 폼 페이지
  assert.equal((await getPage(ids.conflict)).type, 'FORM')
  for (const id of [ids.conflict, ids.noSearchColumns, ids.noClosedAt]) {
    assert.deepEqual((await sync(id)).error, { errorCode: 'ADMIN-409', errorMessage: notSyncable })
  }
  assert.equal((await getPage(ids.overdue)).type, 'FORM')
  assert.deepEqual((await sync(ids.overdue)).error, {
    errorCode: 'ADMIN-409',
    errorMessage: '자동 종료 시점이 지나 종료된 조회 페이지입니다.',
  })
  for (const id of [ids.gone, '1']) assert.equal((await sync(id)).error.errorCode, 'EVENT-404')
})

test('응답이 70초 걸리는 페이지의 지금 동기화는 65초에 시간 초과로 끝난다', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    let failure = null
    const request = sync(PREVIEW_PAGE_IDS.slow, { timeout: ADMIN_SYNC_TIMEOUT_MS }).catch((error) => {
      failure = error
    })
    mock.timers.tick(ADMIN_SYNC_TIMEOUT_MS - 1)
    await Promise.resolve()
    assert.equal(failure, null)
    mock.timers.tick(1)
    await request
    assert.equal(isTimeoutError(failure), true)
  } finally {
    mock.timers.reset()
  }
})

test('지금 동기화 기록에는 성공과 실패의 자세한 값이 있고, 그 페이지의 상세에도 보인다', async () => {
  const { content, counts } = await getData('/v1/admin/logs?action=SYNC')
  assert.equal(content.length, counts.sync)
  assert.ok(content.every((log) => log.action === 'PAGE_SYNC' && log.reason === null))
  const results = content.map((log) => [log.result, log.syncErrorCode, log.newResponseCount])
  for (const expected of [
    ['SUCCESS', null, 3],
    ['SUCCESS', null, 0],
    ['FAILED', 'GOOGLE_PERMISSION', null],
    ['FAILED', 'SOMETHING_NEW', null],
  ]) {
    assert.ok(results.some((result) => JSON.stringify(result) === JSON.stringify(expected)), String(expected))
  }
  const { logs } = await getPage(PREVIEW_PAGE_IDS.permission)
  assert.deepEqual(logs.map((log) => log.syncErrorCode), ['GOOGLE_PERMISSION'])
})

test('강제 종료 기록은 실제로 있는 종료되거나 그 뒤 삭제된 페이지를 가리키고, 그 상세에도 보인다', async () => {
  const { content } = await getData('/v1/admin/logs?action=CLOSE')
  const pages = await Promise.all(content.map((log) => getPage(log.target.id)))
  assert.deepEqual(pages.map((page) => page.status).sort(), ['CLOSED', 'DELETED'])
  for (const [index, log] of content.entries()) {
    const page = pages[index]
    assert.equal(page.title, log.target.name)
    assert.ok(page.logs.some(({ id }) => id === log.id))
    assert.equal(page.closedAt, log.createdAt)
  }
  assert.deepEqual((await getPage(PREVIEW_PAGE_IDS.normal)).logs, [])
})

test('없는 조회 페이지는 HTTP 200 의 EVENT-404 로 돌려준다', async () => {
  for (const response of [await get('/v1/admin/pages/1'), await close('1'), await close(PREVIEW_PAGE_IDS.gone)]) {
    assert.equal(response.success, false)
    assert.equal(response.error.errorCode, 'EVENT-404')
  }
  // 화면을 연 뒤 없어진 경우라 상세는 열린다.
  assert.equal((await getPage(PREVIEW_PAGE_IDS.gone)).status, 'ACTIVE')
})

test('삭제된 페이지를 강제 종료하거나 지금 동기화하면 이미 삭제됐다고 알린다', async () => {
  // 파일 페이지와 구글 폼 페이지 모두 형식이나 종료 여부보다 삭제됐는지를 먼저 본다.
  for (const id of [PREVIEW_PAGE_IDS.softDeleted, PREVIEW_PAGE_IDS.softDeletedActive]) {
    for (const response of [await close(id), await sync(id)]) {
      assert.deepEqual(response, {
        success: false,
        error: { errorCode: 'ADMIN-409', errorMessage: '이미 삭제된 조회 페이지입니다.' },
      })
    }
  }
})

test('강제 종료의 결과는 페이지마다 정해져 있고 데이터를 바꾸지 않는다', async () => {
  const ids = PREVIEW_PAGE_IDS
  assert.deepEqual(await close(ids.normal), { success: true })
  assert.equal((await getPage(ids.normal)).status, 'ACTIVE')

  // 화면을 연 뒤 회원이 먼저 종료한 페이지와 원래 종료돼 있던 페이지
  assert.equal((await getPage(ids.conflict)).status, 'ACTIVE')
  for (const id of [ids.conflict, ids.forceClosed]) {
    assert.deepEqual((await close(id)).error, {
      errorCode: 'ADMIN-409',
      errorMessage: '이미 종료된 조회 페이지입니다.',
    })
  }
})

test('강제 종료의 사유가 비거나 200자를 넘으면 HTTP 400 으로 거절한다', async () => {
  for (const body of [undefined, {}, { reason: ' ' }, { reason: '가'.repeat(201) }]) {
    await assert.rejects(
      postServiceAdminPreview(`/v1/admin/pages/${PREVIEW_PAGE_IDS.normal}/close`, body, {}, { delayMs: 0 }),
      (error) => {
        assert.equal(error.response.status, 400)
        assert.equal(error.response.data.errorCode, 'ADMIN-400')
        return true
      },
    )
  }
})

test('응답이 70초 걸리는 페이지의 강제 종료는 기본 제한 시간(20초)에 시간 초과로 끝난다', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    let failure = null
    const request = close(PREVIEW_PAGE_IDS.slow).catch((error) => {
      failure = error
    })
    mock.timers.tick(DEFAULT_TIMEOUT_MS - 1)
    await Promise.resolve()
    assert.equal(failure, null)
    mock.timers.tick(1)
    await request
    assert.equal(isTimeoutError(failure), true)
  } finally {
    mock.timers.reset()
  }
})

test('현황은 계약과 같은 필드를 돌려준다', async () => {
  const stats = await getData('/v1/admin/stats')
  assert.deepEqual(keys(stats), [
    'activePages',
    'asOf',
    'members',
    'monthly',
    'pageComposition',
    'people',
    'today',
    'topPages',
    'viewTrend',
    'views',
  ])
  assert.deepEqual(keys(stats.members), ['joinedLast7Days', 'total'])
  assert.deepEqual(keys(stats.activePages), ['createdLast7Days', 'total'])
  assert.deepEqual(keys(stats.views), ['last7Days', 'total'])
  assert.deepEqual(keys(stats.people), ['total'])
  assert.deepEqual(keys(stats.viewTrend), ['days', 'recordStartDate', 'total'])
  assert.deepEqual(keys(stats.pageComposition), ['active', 'closed', 'deleted', 'file', 'form', 'total'])
  assert.match(stats.asOf, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  assert.equal(stats.asOf.slice(0, 10), stats.today)
})

test('현황의 조회 추이는 30일이고, 기록을 시작하기 전은 null, 조회가 없던 날은 0 이다', async () => {
  const { today, views, viewTrend } = await getData('/v1/admin/stats')
  const { days, recordStartDate, total } = viewTrend
  assert.equal(days.length, 30)
  assert.equal(days.at(-1).date, today)
  days.forEach((day, index) => {
    assert.deepEqual(keys(day), ['date', 'views'])
    if (index > 0) assert.equal(Date.parse(day.date) - Date.parse(days[index - 1].date), 24 * 60 * 60 * 1000)
    assert.equal(day.views === null, day.date < recordStartDate)
  })
  assert.ok(days.some((day) => day.views === null))
  assert.ok(days.some((day) => day.views === 0))
  assert.equal(total, days.reduce((sum, day) => sum + (day.views ?? 0), 0))
  assert.equal(views.last7Days, days.slice(-7).reduce((sum, day) => sum + (day.views ?? 0), 0))
})

test('미리보기의 날짜는 기기 시간대가 달라도 한국 날짜로 같다', () => {
  // 한국은 2027년 1월 1일 0시 30분, 다른 시간대는 아직 2026년이거나 1월 1일 낮이다.
  const script = `
    const RealDate = Date
    const now = RealDate.parse('2026-12-31T15:30:00Z')
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [now])) }
      static now() { return now }
    }
    const { getServiceAdminPreview, PREVIEW_PAGE_IDS } = await import(${JSON.stringify(new URL('./localPreviewServiceAdmin.js', import.meta.url).href)})
    const read = async (url) => (await getServiceAdminPreview(url, { delayMs: 0 })).data
    const stats = await read('/v1/admin/stats')
    const page = await read('/v1/admin/pages/' + PREVIEW_PAGE_IDS.endsToday)
    process.stdout.write(JSON.stringify({ stats, activeUntil: page.activeUntil }))`
  const outputs = ['Asia/Seoul', 'UTC', 'America/Los_Angeles', 'Pacific/Kiritimati'].map((TZ) => {
    const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ },
      encoding: 'utf8',
    })
    assert.equal(stderr, '', TZ)
    return stdout
  })

  const { stats, activeUntil } = JSON.parse(outputs[0])
  assert.deepEqual([stats.asOf, stats.today], ['2027-01-01T00:30:00', '2027-01-01'])
  assert.equal(stats.viewTrend.days.at(-1).date, '2027-01-01')
  assert.deepEqual(
    stats.monthly.map(({ month }) => month),
    ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'],
  )
  assert.equal(activeUntil.slice(0, 10), '2027-01-01')
  for (const output of outputs) assert.equal(output, outputs[0])
})

test('현황의 숫자는 목록과 맞는다', async () => {
  const stats = await getData('/v1/admin/stats')
  const { counts } = await getPages({})
  const { total, active, closed, deleted, file, form } = stats.pageComposition
  assert.equal(stats.members.total, (await getData('/v1/admin/members')).totalElements)
  assert.deepEqual([total, active, closed, deleted], [counts.all, counts.active, counts.closed, counts.deleted])
  assert.equal(active + closed + deleted, total)
  assert.equal(file + form, total)
  assert.equal(stats.activePages.total, active)

  assert.equal(stats.monthly.length, 6)
  assert.equal(stats.monthly.at(-1).month, stats.today.slice(0, 7))
  const months = stats.monthly.map(({ month }) => month)
  assert.deepEqual(months, [...new Set(months)].sort())
  for (const item of stats.monthly) assert.deepEqual(keys(item), ['createdPages', 'joinedMembers', 'month'])

  assert.equal(stats.topPages.length, 5)
  for (const [index, top] of stats.topPages.entries()) {
    assert.deepEqual(keys(top), ['id', 'title', 'viewCount'])
    const page = await getPage(top.id)
    assert.deepEqual([page.title, page.viewCount], [top.title, top.viewCount])
    if (index > 0) assert.ok(top.viewCount <= stats.topPages[index - 1].viewCount)
  }
  // 조회가 많은 페이지에는 삭제된 페이지도 들어간다.
  assert.ok(stats.topPages.some(({ id }) => id === PREVIEW_PAGE_IDS.softDeleted))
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
  for (const url of ['/v1/admin/stats/daily', '/v1/admin/pages/abc']) {
    await assert.rejects(get(url), /로컬 미리보기 응답이 없는 요청/)
  }
  await assert.rejects(post(1, 'delete'), /로컬 미리보기 응답이 없는 요청/)
  await assert.rejects(
    postServiceAdminPreview(`/v1/admin/pages/${PREVIEW_PAGE_IDS.normal}/reopen`, {}, {}, { delayMs: 0 }),
    /로컬 미리보기 응답이 없는 요청/,
  )
})
