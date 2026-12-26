import './EventStatusScreen.css'
import { Link } from 'react-router-dom'
import GradientLayout from '../gradientLayout/GradientLayout'

const STATUS_CONFIG = {
  closed: {
    heroText: 'CLOSED',
    badgeText: 'Page Closed',
    title: '종료된 조회 페이지입니다',
    description: '조회가 마감되어 더 이상 확인할 수 없어요.\n문의 사항은 운영자에게 연락해주세요.',
    actionType: 'home',
    stickers: [
      { type: 'clockBadge', slot: 'tl', delay: '0s', duration: '6.8s' },
      { type: 'orbitPlanet', slot: 'tr', delay: '0.8s', duration: '7.4s' },
      { type: 'formCard', slot: 'mr', delay: '1.2s', duration: '6.4s' },
      { type: 'excelCard', slot: 'ml', delay: '0.4s', duration: '7.0s' },
      { type: 'qrTile', slot: 'br-inner', delay: '1.5s', duration: '6.6s' },
      { type: 'checkPill', slot: 'br-outer', delay: '0.6s', duration: '7.2s', desktopOnly: true },
      { type: 'squigglePurple', slot: 'far-tl', delay: '1.0s', duration: '8.0s' },
      { type: 'squiggleTeal', slot: 'bc', delay: '0.3s', duration: '7.6s', desktopOnly: true },
      { type: 'sparkle', slot: 'tc', delay: '0.5s', duration: '5.6s', desktopOnly: true },
      { type: 'sparkle', slot: 'mid-br', delay: '1.8s', duration: '6.0s', desktopOnly: true },
    ],
  },
  notFound: {
    heroText: '404',
    badgeText: '404 Error',
    title: '조회 페이지를 찾을 수 없습니다',
    description: '삭제되었거나 잘못된 링크예요.\n안내받은 주소를 다시 확인해주세요.',
    actionType: 'home',
    stickers: [
      { type: 'lookupBadge', slot: 'tl', delay: '0s', duration: '6.8s' },
      { type: 'alertTri', slot: 'tr', delay: '0.9s', duration: '7.2s' },
      { type: 'formCard', slot: 'mr', delay: '1.4s', duration: '6.6s' },
      { type: 'excelCard', slot: 'ml', delay: '0.5s', duration: '7.1s' },
      { type: 'orbitPlanet', slot: 'bc', delay: '0.2s', duration: '7.6s' },
      { type: 'qrTile', slot: 'br-inner', delay: '1.1s', duration: '6.4s', desktopOnly: true },
      { type: 'squigglePurple', slot: 'far-tl', delay: '0.7s', duration: '8.2s' },
      { type: 'squiggleTeal', slot: 'far-tr', delay: '1.6s', duration: '7.8s', desktopOnly: true },
      { type: 'sparkle', slot: 'tc', delay: '0.4s', duration: '5.8s', desktopOnly: true },
      { type: 'sparkle', slot: 'mid-br', delay: '1.9s', duration: '6.2s', desktopOnly: true },
    ],
  },
  maintenance: {
    heroText: 'PAUSED',
    badgeText: 'Maintenance',
    title: '서비스 점검 중입니다',
    description: '잠시 후 다시 조회해주세요.\n신청 내역에는 영향이 없어요.',
    actionType: 'retry',
    stickers: [
      { type: 'clockBadge', slot: 'tl', delay: '0s', duration: '6.8s' },
      { type: 'orbitPlanet', slot: 'tr', delay: '0.7s', duration: '7.4s' },
      { type: 'lookupBadge', slot: 'mr', delay: '1.3s', duration: '6.8s' },
      { type: 'excelCard', slot: 'ml', delay: '0.4s', duration: '7.0s', desktopOnly: true },
      { type: 'formCard', slot: 'br-inner', delay: '1.0s', duration: '6.5s' },
      { type: 'qrTile', slot: 'bc', delay: '0.6s', duration: '7.2s' },
      { type: 'squigglePurple', slot: 'far-tl', delay: '1.2s', duration: '8.0s' },
      { type: 'squiggleTeal', slot: 'far-tr', delay: '0.3s', duration: '7.6s', desktopOnly: true },
      { type: 'sparkle', slot: 'tc', delay: '0.8s', duration: '5.8s', desktopOnly: true },
    ],
  },
  error: {
    heroText: 'ERROR',
    badgeText: 'Temporary Error',
    title: '조회 페이지를 불러오지 못했습니다',
    description: '일시적인 오류가 발생했어요.\n잠시 후 다시 시도해주세요.',
    actionType: 'retry',
    stickers: [
      { type: 'alertTri', slot: 'tl', delay: '0s', duration: '6.6s' },
      { type: 'orbitPlanet', slot: 'tr', delay: '0.7s', duration: '7.4s' },
      { type: 'lookupBadge', slot: 'mr', delay: '1.3s', duration: '6.8s' },
      { type: 'excelCard', slot: 'ml', delay: '0.4s', duration: '7.0s', desktopOnly: true },
      { type: 'formCard', slot: 'br-inner', delay: '1.0s', duration: '6.5s' },
      { type: 'qrTile', slot: 'bc', delay: '0.6s', duration: '7.2s' },
      { type: 'squigglePurple', slot: 'far-tl', delay: '1.2s', duration: '8.0s' },
      { type: 'squiggleTeal', slot: 'far-tr', delay: '0.3s', duration: '7.6s', desktopOnly: true },
      { type: 'sparkle', slot: 'tc', delay: '0.8s', duration: '5.8s', desktopOnly: true },
    ],
  },
}

// Figma '조회 페이지 · 상태 안내 시안 (UX-3 · 인프런 404 스타일)' 의 2.5D 브랜드 오브젝트 SVG.
// 라이트·다크 색은 CSS 커스텀 프로퍼티(--status-sticker-*)로 분기한다.
function StickerGraphic({ type }) {
  switch (type) {
    case 'formCard':
      return (
        <svg viewBox='0 0 96 96' fill='none' aria-hidden='true'>
          <rect x='10' y='14' width='76' height='72' rx='20' fill='var(--sticker-form-back)' />
          <rect x='14' y='10' width='68' height='68' rx='18' fill='var(--sticker-form-front)' />
          <circle cx='32' cy='32' r='4.5' fill='var(--sticker-form-ink)' />
          <rect x='42' y='28.5' width='24' height='7' rx='3.5' fill='var(--sticker-form-ink)' />
          <circle cx='32' cy='48' r='4.5' fill='var(--sticker-form-ink)' fillOpacity='0.85' />
          <rect x='42' y='44.5' width='20' height='7' rx='3.5' fill='var(--sticker-form-ink)' fillOpacity='0.85' />
          <circle cx='32' cy='64' r='4.5' fill='var(--sticker-form-ink)' fillOpacity='0.7' />
          <rect x='42' y='60.5' width='14' height='7' rx='3.5' fill='var(--sticker-form-ink)' fillOpacity='0.7' />
        </svg>
      )
    case 'excelCard':
      return (
        <svg viewBox='0 0 96 96' fill='none' aria-hidden='true'>
          <rect x='10' y='14' width='76' height='72' rx='20' fill='var(--sticker-file-back)' />
          <rect x='14' y='10' width='68' height='68' rx='18' fill='var(--sticker-file-front)' />
          <rect x='26' y='26' width='44' height='10' rx='4' fill='var(--sticker-file-ink)' fillOpacity='0.95' />
          <rect x='26' y='42' width='19' height='10' rx='4' fill='var(--sticker-file-ink)' fillOpacity='0.75' />
          <rect x='51' y='42' width='19' height='10' rx='4' fill='var(--sticker-file-ink)' fillOpacity='0.75' />
          <rect x='26' y='57' width='19' height='10' rx='4' fill='var(--sticker-file-ink)' fillOpacity='0.55' />
          <rect x='51' y='57' width='19' height='10' rx='4' fill='var(--sticker-file-ink)' fillOpacity='0.55' />
        </svg>
      )
    case 'lookupBadge':
      return (
        <svg viewBox='0 0 92 92' fill='none' aria-hidden='true'>
          <circle cx='46' cy='49' r='36' fill='var(--sticker-view-back)' />
          <circle cx='46' cy='44' r='34' fill='var(--sticker-view-front)' />
          <circle cx='42' cy='41' r='11' stroke='var(--sticker-view-ink)' strokeWidth='5' />
          <path d='M51 50L60 59' stroke='var(--sticker-view-ink)' strokeWidth='5.5' strokeLinecap='round' />
        </svg>
      )
    case 'qrTile':
      return (
        <svg viewBox='0 0 88 88' fill='none' aria-hidden='true'>
          <rect x='8' y='12' width='72' height='68' rx='18' fill='var(--sticker-qr-back)' />
          <rect x='10' y='8' width='68' height='68' rx='16' fill='var(--sticker-qr-front)' />
          <rect x='22' y='20' width='16' height='16' rx='4' stroke='var(--sticker-qr-ink)' strokeWidth='4' />
          <rect x='50' y='20' width='16' height='16' rx='4' stroke='var(--sticker-qr-ink)' strokeWidth='4' />
          <rect x='22' y='48' width='16' height='16' rx='4' stroke='var(--sticker-qr-ink)' strokeWidth='4' />
          <rect x='49' y='47' width='7' height='7' rx='2' fill='var(--sticker-qr-ink)' />
          <rect x='60' y='47' width='7' height='7' rx='2' fill='var(--sticker-qr-ink)' />
          <rect x='49' y='58' width='7' height='7' rx='2' fill='var(--sticker-qr-ink)' />
          <rect x='60' y='58' width='7' height='7' rx='2' fill='var(--sticker-qr-ink)' />
        </svg>
      )
    case 'alertTri':
      return (
        <svg viewBox='0 0 96 90' fill='none' aria-hidden='true'>
          <path
            d='M48 12L86 78H10L48 12Z'
            fill='var(--sticker-alert-back)'
            stroke='var(--sticker-alert-back)'
            strokeWidth='10'
            strokeLinejoin='round'
          />
          <path
            d='M48 10L82 72H14L48 10Z'
            fill='var(--sticker-alert-inner)'
            stroke='var(--sticker-alert-front)'
            strokeWidth='7'
            strokeLinejoin='round'
          />
          <path d='M48 33V50' stroke='var(--sticker-alert-front)' strokeWidth='6.5' strokeLinecap='round' />
          <circle cx='48' cy='60.5' r='3.6' fill='var(--sticker-alert-front)' />
        </svg>
      )
    case 'clockBadge':
      return (
        <svg viewBox='0 0 92 92' fill='none' aria-hidden='true'>
          <circle cx='46' cy='49' r='36' fill='var(--sticker-clock-back)' />
          <circle cx='46' cy='44' r='34' fill='var(--sticker-clock-front)' />
          <circle cx='46' cy='44' r='20' stroke='var(--sticker-clock-ink)' strokeWidth='4.5' />
          <path
            d='M46 33V45L54 49'
            stroke='var(--sticker-clock-ink)'
            strokeWidth='4.5'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      )
    case 'orbitPlanet':
      return (
        <svg viewBox='0 0 112 84' fill='none' aria-hidden='true'>
          <circle cx='56' cy='42' r='22' fill='var(--sticker-orbit-core)' />
          <ellipse
            cx='56'
            cy='42'
            rx='48'
            ry='16'
            transform='rotate(-18 56 42)'
            stroke='var(--sticker-orbit-ring)'
            strokeWidth='4.5'
          />
          <circle cx='94' cy='29' r='6' fill='var(--sticker-orbit-dot)' />
        </svg>
      )
    case 'squigglePurple':
      return (
        <svg viewBox='0 0 78 78' fill='none' aria-hidden='true'>
          <path
            d='M18 14C34 16 14 34 32 38C50 42 28 58 48 64'
            stroke='var(--sticker-squiggle-purple)'
            strokeWidth='7.5'
            strokeLinecap='round'
          />
        </svg>
      )
    case 'squiggleTeal':
      return (
        <svg viewBox='0 0 82 72' fill='none' aria-hidden='true'>
          <path
            d='M12 52L26 20L46 48L68 18'
            stroke='var(--sticker-squiggle-teal)'
            strokeWidth='7'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      )
    case 'checkPill':
      return (
        <svg viewBox='0 0 80 80' fill='none' aria-hidden='true'>
          <circle cx='40' cy='43' r='30' fill='var(--sticker-check-back)' />
          <circle cx='40' cy='39' r='28' fill='var(--sticker-check-front)' />
          <path
            d='M29 39L37 47L52 31'
            stroke='var(--sticker-check-ink)'
            strokeWidth='5.5'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      )
    case 'sparkle':
    default:
      return (
        <svg viewBox='0 0 44 44' fill='none' aria-hidden='true'>
          <path
            d='M22 2L26.5 17.5L42 22L26.5 26.5L22 42L17.5 26.5L2 22L17.5 17.5L22 2Z'
            fill='var(--sticker-sparkle)'
            fillOpacity='0.9'
          />
        </svg>
      )
  }
}

export default function EventStatusScreen({ status = 'notFound', onRetry }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.notFound

  return (
    <GradientLayout className={`event-status event-status--${status}`}>
      <div className='event-status__stage' aria-hidden='true'>
        <div className='event-status__orbitRing' />
        <div className='event-status__glow' />
        {config.stickers.map((sticker, index) => (
          <div
            key={`${sticker.type}-${sticker.slot}-${index}`}
            className={`event-status__sticker event-status__sticker--${sticker.slot} event-status__sticker--${sticker.type}${sticker.desktopOnly ? ' event-status__sticker--desktopOnly' : ''}`}
            style={{
              '--float-delay': sticker.delay,
              '--float-duration': sticker.duration,
            }}
          >
            <StickerGraphic type={sticker.type} />
          </div>
        ))}
        <div className='event-status__hero'>{config.heroText}</div>
      </div>

      <section className='event-status__card' aria-labelledby='event-status-title'>
        <span className='event-status__badge'>{config.badgeText}</span>
        <div className='event-status__copy'>
          <h1 id='event-status-title' className='event-status__title'>
            {config.title}
          </h1>
          <p className='event-status__description'>{config.description}</p>
        </div>
        {config.actionType === 'retry' ? (
          <button
            type='button'
            className='event-status__button event-status__button--primary'
            onClick={onRetry}
          >
            다시 시도
          </button>
        ) : (
          <Link to='/' className='event-status__button event-status__button--secondary'>
            홈으로 가기
          </Link>
        )}
      </section>
    </GradientLayout>
  )
}
