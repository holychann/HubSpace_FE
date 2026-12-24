import { getLongestValue } from '../utils/overviewStats'
import OverviewSection from './OverviewSection'

// 최근 6개월의 세로 막대. 0 인 달은 막대 없이 숫자만 보인다. 화면 낭독기에는 '7월 2명'처럼 달과 함께 읽힌다.
export default function MonthlyBars({ title, note, unit, bars }) {
  return (
    <OverviewSection title={title} note={note}>
      <ul className='overview-months' style={{ '--value-length': getLongestValue(bars) }}>
        {bars.map(({ month, value, ratio }, index) => (
          <li key={index} className='overview-month'>
            <span className='serviceAdmin-visuallyHidden'>
              {month} {value}
              {unit}
            </span>
            <span className='overview-month__column' aria-hidden='true'>
              <span className={ratio > 0 ? 'overview-month__value' : 'overview-month__value overview-value--zero'}>
                {value}
              </span>
              {ratio > 0 && <span className='overview-month__bar' style={{ '--bar-ratio': ratio }} />}
            </span>
            <span className='overview-month__label' aria-hidden='true'>
              {month}
            </span>
          </li>
        ))}
      </ul>
    </OverviewSection>
  )
}
