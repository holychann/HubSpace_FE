import { Link } from 'react-router-dom'
import { getLongestValue } from '../utils/overviewStats'

/**
 * 이름, 가로 막대, 숫자가 한 줄인 목록. path 가 있으면 줄 전체가 그 주소로 가는 링크다.
 * @param bars { id, label, value, ratio, path? } 의 배열
 * @param unit 화면 낭독기가 숫자 뒤에 붙여 읽을 단위
 */
export default function RowBars({ bars, unit, className }) {
  return (
    <ul className={`overview-rows ${className}`} style={{ '--value-length': getLongestValue(bars) }}>
      {bars.map(({ id, label, value, ratio, path }) => {
        const content = (
          <>
            <span className='overview-row__label'>{label}</span>
            <span className='overview-row__track'>
              {ratio > 0 && <span className='overview-row__bar' style={{ '--bar-ratio': ratio }} />}
              <span className={ratio > 0 ? 'overview-row__value' : 'overview-row__value overview-value--zero'}>
                {value}
                <span className='serviceAdmin-visuallyHidden'>{unit}</span>
              </span>
            </span>
          </>
        )
        return (
          <li key={id} className='overview-rows__item'>
            {path ? (
              <Link to={path} className='overview-row overview-row--link'>
                {content}
              </Link>
            ) : (
              <div className='overview-row'>{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
