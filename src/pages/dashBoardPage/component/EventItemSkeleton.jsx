import './EventItem.css'
import Skeleton from '../../../components/skeleton/Skeleton'

// 목록을 불러오는 동안 EventItem 자리에 보이는 카드. 높이를 실제 카드(파일명 없는 경우)와 맞춰
// 목록이 들어와도 화면이 덜 흔들리게 한다. 링크 상자 높이는 화면 폭에 따라 EventItem.css 가 정한다.
export default function EventItemSkeleton() {
  return (
    <div className='eventItem' aria-hidden='true'>
      <div className='eventItem-header__header'>
        <div className='eventItem-title'>
          <Skeleton width={33} height={21} radius={11} />
          <Skeleton width='min(180px, 60%)' height={20} />
        </div>
        <div className='eventItem-info'>
          <Skeleton width={64} height={14} />
          <Skeleton width={56} height={14} />
          <Skeleton width={96} height={14} />
        </div>
      </div>
      <div className='eventItem-links'>
        <Skeleton height='var(--event-link-height)' radius={10} />
      </div>
    </div>
  )
}
