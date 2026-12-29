import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getPageListPath, getPageStatusParam, getPagesEmptyMessage, PAGE_TABS } from './pageList.js'

test('탭은 전체·진행 중·동기화 이상·종료·삭제이고 서버의 개수 이름과 짝을 이룬다', () => {
  assert.deepEqual(PAGE_TABS, [
    { value: '', label: '전체', countKey: 'all' },
    { value: 'ACTIVE', label: '진행 중', countKey: 'active' },
    { value: 'ISSUE', label: '동기화 이상', countKey: 'issue' },
    { value: 'CLOSED', label: '종료', countKey: 'closed' },
    { value: 'DELETED', label: '삭제', countKey: 'deleted' },
  ])
})

test('화면 주소의 상태는 아는 탭만 받고 나머지는 전체로 본다', () => {
  assert.equal(getPageStatusParam('ACTIVE'), 'ACTIVE')
  assert.equal(getPageStatusParam('ISSUE'), 'ISSUE')
  assert.equal(getPageStatusParam('CLOSED'), 'CLOSED')
  assert.equal(getPageStatusParam('DELETED'), 'DELETED')
  for (const value of [null, '', 'issue', 'active', 'deleted', 'FOO']) assert.equal(getPageStatusParam(value), '')
})

test('목록 주소에는 고른 값만 붙이고 첫 페이지는 적지 않는다', () => {
  assert.equal(getPageListPath({ status: '', q: '', page: 1 }), '/admin/pages')
  assert.equal(getPageListPath({ status: 'CLOSED', q: '', page: 3 }), '/admin/pages?status=CLOSED&page=3')
  assert.equal(getPageListPath({ status: 'DELETED', q: '', page: 1 }), '/admin/pages?status=DELETED')
})

test('조회 링크를 붙여 넣어도 주소에서 그대로 되읽을 수 있다', () => {
  const link = 'https://listtofind.com/search?eventId=812345678901234567'
  const url = new URL(getPageListPath({ status: 'ACTIVE', q: link, page: 1 }), 'http://hubspace.local')
  assert.equal(url.searchParams.get('q'), link)
  assert.equal(url.searchParams.get('status'), 'ACTIVE')
  assert.equal(url.searchParams.get('eventId'), null)
})

test('빈 목록은 검색어, 탭 순서로 이유를 알린다', () => {
  assert.equal(getPagesEmptyMessage({ status: '', q: '' }), '조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'ACTIVE', q: '' }), '진행 중인 조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'ISSUE', q: '' }), '동기화 이상이 있는 조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'ISSUE', q: 'MT' }), '‘MT’에 맞는 조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'CLOSED', q: '' }), '종료된 조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'CLOSED', q: 'MT' }), '‘MT’에 맞는 조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'DELETED', q: '' }), '삭제된 조회 페이지가 없어요.')
  assert.equal(getPagesEmptyMessage({ status: 'DELETED', q: 'MT' }), '‘MT’에 맞는 조회 페이지가 없어요.')
})
