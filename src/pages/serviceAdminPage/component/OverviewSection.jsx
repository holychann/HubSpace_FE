import { useId } from 'react'

// 현황의 구역 하나. note 는 제목 오른쪽의 보조 문구다.
export default function OverviewSection({ title, note, className = '', children }) {
  const titleId = useId()

  return (
    <section className={`overview-section ${className}`.trim()} aria-labelledby={titleId}>
      <div className='overview-section__heading'>
        <h2 id={titleId} className='overview-section__title'>
          {title}
        </h2>
        <p className='overview-section__note'>{note}</p>
      </div>
      {children}
    </section>
  )
}
