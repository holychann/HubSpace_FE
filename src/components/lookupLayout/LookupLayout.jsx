import GradientLayout from '../gradientLayout/GradientLayout'
import './LookupLayout.css'

// 조회 화면과 결과 화면이 함께 쓰는 틀. 본문~버튼 묶음을 같은 자리에 가운데 정렬해,
// 내용 길이가 달라도 조회 → 로딩 → 결과로 넘어갈 때 화면의 중심이 그대로다.
// variant: 'query'(조회 화면) | 'result'(결과 화면)
// wideGap: 본문이 짧은 결과(카드 없음)에서 모바일은 간격을 64px로 넓히고,
//          768px 이상에서는 64px 간격을 유지하며 로고와 푸터 사이 정중앙에 놓이도록 여백을 맞춘다.
export default function LookupLayout({ children, action, variant = 'query', wideGap = false }) {
  const className = [
    'lookup-layout',
    `lookup-layout--${variant}`,
    wideGap && 'lookup-layout--wide-gap',
  ].filter(Boolean).join(' ')

  return (
    <GradientLayout className={className}>
      <div className='lookup-layout__group'>
        <div className='lookup-layout__content'>{children}</div>
        <div className='lookup-layout__actions'>{action}</div>
      </div>
    </GradientLayout>
  )
}
