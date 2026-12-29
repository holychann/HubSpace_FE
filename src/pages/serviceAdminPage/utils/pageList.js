// 조회 페이지 목록의 탭과 주소. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { withQuery } from './serviceAdminQuery.js'

// value 는 서버의 status 쿼리, countKey 는 응답의 counts 에 든 이름이다.
// 동기화 이상은 진행 중인 페이지의 일부라 진행 중에도 함께 들어 있다.
export const PAGE_TABS = [
  { value: '', label: '전체', countKey: 'all' },
  { value: 'ACTIVE', label: '진행 중', countKey: 'active' },
  { value: 'ISSUE', label: '동기화 이상', countKey: 'issue' },
  { value: 'CLOSED', label: '종료', countKey: 'closed' },
  { value: 'DELETED', label: '삭제', countKey: 'deleted' },
]

// 서버가 모르는 값을 보내면 400 이 된다. 고쳐 쓴 주소는 전체로 본다.
export const getPageStatusParam = (value) => (PAGE_TABS.some((tab) => tab.value === value) ? value : '')

export const getPageListPath = ({ status, q, page }) =>
  withQuery('/admin/pages', { status, q, page: page > 1 ? page : null })

const EMPTY_MESSAGES = {
  ACTIVE: '진행 중인 조회 페이지가 없어요.',
  ISSUE: '동기화 이상이 있는 조회 페이지가 없어요.',
  CLOSED: '종료된 조회 페이지가 없어요.',
  DELETED: '삭제된 조회 페이지가 없어요.',
}

export const getPagesEmptyMessage = ({ status, q }) =>
  q ? `‘${q}’에 맞는 조회 페이지가 없어요.` : (EMPTY_MESSAGES[status] ?? '조회 페이지가 없어요.')
