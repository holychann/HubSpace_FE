import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useEnteredOnce } from '../utils/enteredOnce'
import { fitChatViewport, fitHeroPeek } from './chatViewport'

// 운영진에게 온 문의 (예시) 14건. 대화마다 안 읽은 메시지는 1~2개다.
// 고정된 스크롤 거리(--pin-distance) 동안 목록 끝까지 넘어가므로, 목록 길이를 바꾸면 그 거리도 함께 바꿔야 넘어가는 속도가 그대로다.
const CHATS = [
  { name: '김*진', preview: '저 신청 됐는지 확인해주실 수 있나요?', unread: 2 },
  { name: '이*우', preview: '미리배움터 신청했는데 명단에 있나요?', unread: 1 },
  { name: '박*연', preview: '혹시 제 신청 확인됐을까요?', unread: 2 },
  { name: '최*호', preview: '신청 완료됐는지 궁금해요!', unread: 1 },
  { name: '안*현', preview: '어제 신청했는데 반영됐을까요?', unread: 1 },
  { name: '전*빈', preview: '명단 확인 가능할까요?', unread: 2 },
  { name: '홍*수', preview: '신청 마감 전에 넣었는데 됐나요?', unread: 1 },
  { name: '유*나', preview: '혹시 제 이름 있나요?', unread: 1 },
  { name: '오*은', preview: '신청 내역 확인 가능할까요?', unread: 1 },
  { name: '서*율', preview: '친구랑 같이 신청했는데 둘 다 됐나요?', unread: 2 },
  { name: '신*영', preview: '제출하고 화면을 바로 닫았는데 들어갔을까요?', unread: 1 },
  { name: '배*준', preview: '신청 확인 부탁드려요!', unread: 2 },
  { name: '문*혁', preview: '구글 폼 제출했는데 접수됐을까요?', unread: 1 },
  { name: '황*지', preview: '신청자 명단은 언제 올라오나요?', unread: 2 },
]
// 아바타 색 이름. 실제 색은 라이트·다크 테마별로 HomePage.css 에 있다.
const AVATAR_TONES = ['sky', 'mint', 'lavender', 'pink']

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 모바일은 화면이 좁아 고정 스크롤을 쓰지 않고, 목록 앞부분만 그대로 보인다.
const MOBILE_QUERY = '(max-width: 767px)'
// 고정된 화면에서 구간 위아래로 남길 여유
const STAGE_MARGIN = 48
// 등장: 문구와 채팅 창은 화면 아래에서 10% 올라왔을 때 나타난다. 늦게 시작하면 빨리 스크롤할 때 보이기 전에 지나간다.
const ENTER = { rootMargin: '0px 0px -10% 0px' }

// 문의 구간: 문구와 채팅 창은 그대로 있고, 화면이 고정된 동안 채팅 목록만 지나간다.
export default function HomeProblem() {
  const sectionRef = useRef(null)
  const innerRef = useRef(null)
  const copyRef = useRef(null)
  const chatRef = useRef(null)
  const viewportRef = useRef(null)
  const rowsRef = useRef(null)
  const [pinned, setPinned] = useState(false)
  // 화면을 고정할 때 구간이 첫 화면 아래쪽에 겹쳐 올라가는 높이
  const [heroPeek, setHeroPeek] = useState(0)

  // 등장은 화면에 처음 들어올 때 한 번만 재생한다(움직임은 HomePage.css 의 --waiting 규칙).
  // 문구와 채팅 창이 나란히 있으면 채팅 창이 먼저 화면에 들어오므로, 그때 문구도 함께 나타난다.
  // 위아래로 쌓인 폭에서는 위에 있는 문구가 먼저 들어와 따로 나타난다.
  const chatEntered = useEnteredOnce(chatRef, ENTER)
  const copyEntered = useEnteredOnce(copyRef, ENTER) || chatEntered

  // 모바일이 아니고, 구간이 한 화면에 들어가고, 동작 줄이기 설정이 아닐 때만 화면을 고정한다.
  // 화면 높이는 window.innerHeight 대신 .home 의 높이(100svh, 도구막대가 다 보일 때의 높이)로 잰다.
  // 스크롤하며 브라우저 도구막대가 숨었다 나타나도 고정이 풀렸다 걸렸다 하지 않는다.
  useEffect(() => {
    const section = sectionRef.current
    const scroller = section.closest('.home')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const update = () => {
      if (window.matchMedia(MOBILE_QUERY).matches) {
        section.style.removeProperty('--chat-viewport-h')
        setPinned(false)
        setHeroPeek(0)
        return
      }

      const headerHeight = parseFloat(getComputedStyle(section).getPropertyValue('--home-header-h')) || 0
      const stageHeight = scroller.clientHeight - headerHeight
      const available = stageHeight - STAGE_MARGIN
      // 목록 창을 뺀 나머지(문구·채팅 머리글 등) 높이만큼을 빼고 남는 높이를 목록 창에 준다.
      const rest = innerRef.current.offsetHeight - viewportRef.current.offsetHeight
      const height = fitChatViewport(available, rest)
      const pin = height !== null && !reduceMotion.matches
      // 고정하지 않을 때는 목록 창을 줄이지 않고 기본 높이로 두고, 첫 화면에 겹치지도 않는다.
      if (pin) section.style.setProperty('--chat-viewport-h', `${height}px`)
      else section.style.removeProperty('--chat-viewport-h')
      setHeroPeek(pin ? fitHeroPeek(stageHeight, rest + height) : 0)

      setPinned(pin)
      section.style.setProperty(
        '--chat-shift',
        `${rowsRef.current.scrollHeight - viewportRef.current.clientHeight}px`,
      )
    }

    update()
    window.addEventListener('resize', update)
    reduceMotion.addEventListener('change', update)
    return () => {
      window.removeEventListener('resize', update)
      reduceMotion.removeEventListener('change', update)
    }
  }, [])

  // 고정하는 동안 첫 화면의 궤도 그림도 아래쪽이 보인 채 함께 머문다(HomePage.css 의 .home-orbit, .home-hero::after).
  // 첫 화면은 이 구간 밖에 있으므로 값을 .home 에 둔다. 구간의 고정 클래스와 같은 화면 갱신에 넣어야
  // 구간과 첫 화면이 한 프레임도 어긋나지 않아서 useLayoutEffect 를 쓴다.
  useLayoutEffect(() => {
    if (!pinned) return undefined

    const scroller = sectionRef.current.closest('.home')
    scroller.style.setProperty('--problem-pinned', '1')
    scroller.style.setProperty('--hero-peek', `${heroPeek}px`)
    return () => {
      scroller.style.removeProperty('--problem-pinned')
      scroller.style.removeProperty('--hero-peek')
    }
  }, [pinned, heroPeek])

  // 고정된 동안의 스크롤 진행도(0~1)만큼 채팅 목록을 넘긴다.
  useEffect(() => {
    const section = sectionRef.current
    const setProgress = (progress) => {
      section.style.setProperty('--chat-progress', String(progress))
    }

    if (!pinned) {
      setProgress(0)
      return undefined
    }

    const scroller = section.closest('.home')
    let frameId = null
    const measure = () => {
      frameId = null
      const headerHeight = parseFloat(getComputedStyle(section).getPropertyValue('--home-header-h')) || 0
      const stageHeight = scroller.clientHeight - headerHeight
      const distance = section.offsetHeight - stageHeight
      if (distance <= 0) return
      setProgress(clamp((headerHeight - section.getBoundingClientRect().top) / distance, 0, 1))
    }
    const onScroll = () => {
      if (frameId === null) frameId = window.requestAnimationFrame(measure)
    }

    measure()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (frameId !== null) window.cancelAnimationFrame(frameId)
    }
  }, [pinned])

  return (
    <section
      ref={sectionRef}
      className={`home-problem${pinned ? ' home-problem--pinned' : ''}`}
      aria-labelledby='home-problem-title'
    >
      <div className='home-problem__stage'>
        <div ref={innerRef} className='home-container home-problem__inner'>
          <div
            ref={copyRef}
            className={`home-problem__copy${copyEntered ? '' : ' home-problem__copy--waiting'}`}
          >
            <h2 id='home-problem-title' className='home-problem__title'>
              <span className='home-problem__title-line home-problem__title-context'>조회 문의,</span>{' '}
              <span className='home-problem__title-line'>아직 직접 응대하시나요?</span>
            </h2>
            <p className='home-problem__lead'>신청이 됐는지 묻는 메시지가 행사마다 와요.</p>
          </div>

          {/* 예시 그림이라 화면 낭독기에서는 숨긴다. 뜻은 제목과 위 문장이 전한다. */}
          <div
            ref={chatRef}
            className={`home-chat${chatEntered ? '' : ' home-chat--waiting'}`}
            aria-hidden='true'
          >
            <div className='home-chat__header'>채팅</div>
            <div ref={viewportRef} className='home-chat__viewport'>
              <ul ref={rowsRef} className='home-chat__rows'>
                {CHATS.map((chat, index) => (
                  <li key={chat.name} className='home-chat__row'>
                    <span
                      className={`home-chat__avatar home-chat__avatar--${AVATAR_TONES[index % AVATAR_TONES.length]}`}
                    />
                    <span className='home-chat__text'>
                      <span className='home-chat__name'>{chat.name}</span>
                      <span className='home-chat__preview'>{chat.preview}</span>
                    </span>
                    <span className='home-chat__badge'>{chat.unread}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
