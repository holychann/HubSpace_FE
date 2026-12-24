import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatCount } from '../utils/serviceAdminFormat'
import {
  closeTooltip,
  fitsInGap,
  formatSpokenDay,
  formatTooltipDay,
  getPointAt,
  getPointByKey,
  getTooltipSide,
  getTrendChart,
  NO_SELECTION,
  selectPoint,
} from '../utils/viewTrend'
import OverviewSection from './OverviewSection'
import './ViewTrend.css'

const toPercent = (ratio) => `${ratio * 100}%`
const toPosition = ({ x, y }) => ({ left: toPercent(x), top: toPercent(y) })

// 요소의 폭. 화면에 그려지기 전에는 null 이다.
const useWidth = () => {
  const [width, setWidth] = useState(null)
  const ref = useCallback((element) => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

// 날짜를 가리키거나 눌러, 또는 화살표 키로 날마다의 조회 수를 본다. 화면 낭독기는 옮길 때마다 aria-valuetext 를 읽는다.
// onSelect 는 고른 날의 말풍선을 열고, onClose 는 말풍선만 닫거나(keepsDay) 고른 날까지 지운다.
function TrendScrubber({ points, recorded, selected, isOpen, onSelect, onClose }) {
  const scrubberRef = useRef(null)
  // 아직 고른 날이 없으면 가장 최근 날부터 시작한다.
  const current = selected ?? recorded.at(-1)

  // 터치로 연 말풍선은 손을 떼도 남겨 두고 바깥을 누르면 닫는다. iOS 는 이때 포커스를 거두지 않는다.
  useEffect(() => {
    if (!isOpen) return undefined
    const closeOutside = (event) => {
      if (!scrubberRef.current?.contains(event.target)) onClose({ keepsDay: false })
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [isOpen, onClose])

  // 포인터가 떠나도 키보드로 보고 있었으면 그날에서 이어 갈 수 있게 남긴다.
  const closeByPointer = (event) => onClose({ keepsDay: event.currentTarget.matches(':focus-visible') })

  const pointTo = (event) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const point = getPointAt(points, (event.clientX - left) / width)
    if (point) onSelect(point)
    else closeByPointer(event)
  }

  const handleKeyDown = (event) => {
    // 뒤로 가기(⌘←)처럼 브라우저가 쓰는 조합은 건드리지 않는다.
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'Escape') {
      onClose({ keepsDay: true })
      return
    }
    const next = getPointByKey(recorded, current, event.key)
    if (!next) return
    // 화살표 키로 화면이 함께 스크롤되지 않게 한다.
    event.preventDefault()
    onSelect(next)
  }

  return (
    <div
      ref={scrubberRef}
      className='viewTrend-scrubber'
      role='slider'
      tabIndex={0}
      aria-label='날짜별 조회 수'
      aria-valuemin={recorded[0].index}
      aria-valuemax={recorded.at(-1).index}
      aria-valuenow={current.index}
      aria-valuetext={`${formatSpokenDay(current.date)} ${formatCount(current.views)}회`}
      onPointerDown={pointTo}
      onPointerMove={pointTo}
      onPointerLeave={(event) => event.pointerType === 'mouse' && closeByPointer(event)}
      onPointerCancel={closeByPointer}
      onKeyDown={handleKeyDown}
      onFocus={(event) => event.currentTarget.matches(':focus-visible') && onSelect(current)}
      onBlur={() => onClose({ keepsDay: false })}
    />
  )
}

// 바깥 줄은 그래프와 폭이 같다. 말풍선은 그 안에서만 움직여 숫자가 길어도 그래프 밖으로 나가지 않는다.
function TrendTooltip({ point }) {
  return (
    <div
      className={`viewTrend-tooltipRow viewTrend-tooltipRow--${getTooltipSide(point.x)}`}
      style={{ '--trend-x': toPercent(point.x), '--trend-y': toPercent(point.y) }}
      aria-hidden='true'
    >
      <div className='viewTrend-tooltip'>
        <span className='viewTrend-tooltip__day'>{formatTooltipDay(point.date)}</span>
        <span className='viewTrend-tooltip__value'>{formatCount(point.views)}회</span>
      </div>
    </div>
  )
}

// 최근 30일의 날짜별 조회 수 (Figma 827:6583, 기록을 시작한 직후 827:6637, 모바일 827:6612)
export default function ViewTrend({ viewTrend }) {
  const chart = useMemo(() => getTrendChart(viewTrend), [viewTrend])
  const { ticks, points, recorded, lines, singles, axisDays, note } = chart
  const [plotRef, plotWidth] = useWidth()
  const [selection, setSelection] = useState(NO_SELECTION)
  const handleSelect = useCallback((point) => setSelection((previous) => selectPoint(previous, point)), [])
  const handleClose = useCallback((options) => setSelection((previous) => closeTooltip(previous, options)), [])

  // 새로고침으로 기록이 바뀌었을 수 있어 자리만 기억하고 값은 다시 찾는다.
  const selected = recorded.find(({ index }) => index === selection.index) ?? null
  // 말풍선과 세로선을 보일 날
  const active = selection.isOpen ? selected : null
  const last = recorded.at(-1) ?? null
  // 점은 고른 날에, 고르지 않았을 때는 가장 최근 날에 둔다.
  const marked = selected ?? last
  const isNoteInGap = note !== null && plotWidth !== null && fitsInGap(note, plotWidth)

  return (
    <OverviewSection title='조회 추이' note={`최근 30일 ${formatCount(viewTrend.total)}회`}>
      {note && plotWidth !== null && !isNoteInGap && <p className='viewTrend-note'>{note.text}</p>}
      <div className='viewTrend'>
        <div className='viewTrend-ticks' aria-hidden='true'>
          {ticks.map(({ value, label }) => (
            <span key={value}>{label}</span>
          ))}
        </div>
        <div ref={plotRef} className='viewTrend-plot'>
          <div aria-hidden='true'>
            {ticks.map(({ value, y }) => (
              <span key={value} className='viewTrend-gridline' style={{ top: toPercent(y) }} />
            ))}
            {active && <span className='viewTrend-guide' style={{ left: toPercent(active.x) }} />}
            {/* 폭에 맞춰 가로세로를 따로 늘인다. 선 굵기는 CSS 의 non-scaling-stroke 로 지킨다. */}
            <svg className='viewTrend-shape' viewBox='0 0 100 100' preserveAspectRatio='none'>
              {lines.map(({ line, area }) => (
                <g key={line}>
                  <path className='viewTrend-area' d={area} />
                  <path className='viewTrend-line' d={line} />
                </g>
              ))}
            </svg>
            {singles.map((point) => (
              <span key={point.index} className='viewTrend-dot' style={toPosition(point)} />
            ))}
            {marked && <span className='viewTrend-dot' style={toPosition(marked)} />}
          </div>
          <div className='viewTrend-days' aria-hidden='true'>
            {axisDays.map(({ x, label, isCompact }) => (
              <span
                key={x}
                className={`viewTrend-day${isCompact ? '' : ' viewTrend-day--wideOnly'}`}
                style={{ left: toPercent(x) }}
              >
                {label}
              </span>
            ))}
          </div>
          {isNoteInGap && (
            <p className='viewTrend-note viewTrend-note--inGap' style={{ width: toPercent(note.end) }}>
              {note.text}
            </p>
          )}
          {last && (
            <TrendScrubber
              points={points}
              recorded={recorded}
              selected={selected}
              isOpen={active !== null}
              onSelect={handleSelect}
              onClose={handleClose}
            />
          )}
          {active && <TrendTooltip point={active} />}
        </div>
      </div>
    </OverviewSection>
  )
}
