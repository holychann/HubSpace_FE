import { toast } from 'sonner'
import CopyIcon from '../../../assets/detail/detail-copy.svg?react'
import { getSettingTexts } from '../../csvDetailPage/utils/adminEventDetail'

function SettingRow({ label, className = '', children }) {
  return (
    <div className='csvDetail-summary__row'>
      <dt className='csvDetail-summary__label'>{label}</dt>
      <dd className={`csvDetail-summary__value ${className}`}>{children}</dd>
    </div>
  )
}

const Chips = ({ columns, className = '' }) =>
  columns.map((column) => (
    <span key={column} className={`csvDetail-summary__chip ${className}`}>
      {column}
    </span>
  ))

/**
 * '현재 설정' 칸. 파일 상세정보와 같은 모양이고, 시트 이름은 아래 'Google 시트' 칸이 보여 주므로 '현재 파일' 행이 없다.
 * 스타일은 CsvDetailPage.css 에 있다. children 은 맨 위의 페이지 이름 행(EventTitleRow)이다.
 */
export default function SheetSettings({ event, children }) {
  const { createdDate, count, viewCount, expiration } = getSettingTexts(event)

  const handleCopyId = () => {
    navigator.clipboard
      .writeText(event.id)
      .then(() => toast.success('ID가 복사되었습니다!'))
      .catch((err) => {
        toast.error('복사 실패', { duration: 2000 })
        console.error('복사 실패:', err)
      })
  }

  return (
    <div className='csvDetail-summary'>
      <div className='csvDetail-summary__title'>현재 설정</div>
      <dl className='csvDetail-summary__list'>
        {children}
        <SettingRow label='페이지 ID' className='csvDetail-summary__value--id'>
          <span>{event.id}</span>
          <button
            type='button'
            className='csvDetail-summary__copy'
            onClick={handleCopyId}
            aria-label='페이지 ID 복사'
          >
            <CopyIcon height={14} aria-hidden='true' />
          </button>
        </SettingRow>
        {createdDate && <SettingRow label='생성일'>{createdDate}</SettingRow>}
        <SettingRow label='현재 명단'>{count}</SettingRow>
        <SettingRow label='조회 수'>{viewCount}</SettingRow>
        {expiration && (
          <SettingRow
            label='자동 종료 예정'
            className={expiration.isSoon ? 'csvDetail-summary__value--soon' : ''}
          >
            {expiration.date}
          </SettingRow>
        )}
        <SettingRow label='조회에 사용할 정보' className='csvDetail-summary__chips'>
          <Chips columns={event.searchColumns} />
        </SettingRow>
        <SettingRow label='조회 결과에 표시할 정보' className='csvDetail-summary__chips'>
          {event.displayColumns.length > 0 ? (
            <Chips columns={event.displayColumns} className='csvDetail-summary__chip--display' />
          ) : (
            <span className='csvDetail-summary__none'>없음</span>
          )}
        </SettingRow>
      </dl>
    </div>
  )
}
