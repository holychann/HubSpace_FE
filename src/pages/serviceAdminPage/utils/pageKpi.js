// 조회 페이지 상세의 숫자 세 칸. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
import { getRemainingDays } from '../../../utils/eventExpiration.js'
import { formatCount, getEndDate } from './serviceAdminFormat.js'

const COUNT_LABELS = {
  FILE: { label: '명단', unit: '명' },
  FORM: { label: '응답', unit: '건' },
}

// 종료 처리는 1시간마다 돌아, 예정일을 막 넘긴 페이지가 잠시 진행 중으로 남는다. 그때 음수를 보이지 않는다.
const getRemaining = (days) => {
  if (days === null) return { value: '-', unit: null }
  if (days < 0) return { value: '곧 종료', unit: null }
  return days === 0 ? { value: '오늘', unit: null } : { value: formatCount(days), unit: '일' }
}

/** @returns {{ label: string, value: string, unit: string | null }[]} */
export const getPageKpis = (page, now = new Date()) => [
  { ...(COUNT_LABELS[page.type] ?? { label: '인원', unit: '명' }), value: formatCount(page.count) },
  { label: '조회 수', value: formatCount(page.viewCount), unit: '회' },
  page.status === 'ACTIVE'
    ? { label: '자동 종료까지', ...getRemaining(getRemainingDays(page.activeUntil, now)) }
    : { label: page.status === 'DELETED' ? '삭제일' : '종료일', value: getEndDate(page), unit: null },
]
