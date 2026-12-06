import { useRef } from 'react'
import { useEnteredOnce } from '../utils/enteredOnce'

// 연락하지 않은 신청자와 묻지 않은 이유 (예시). 대부분은 그냥 기다리고, 다시 신청하는 사람은 드물다.
// 넓은 화면에서는 한 줄에 두 명씩 놓인다. 다시 신청한 사람이 첫 줄에도, 흐려지는 마지막 줄에도 오지 않는 순서다.
const SILENT_APPLICANTS = [
  { name: '정*아', reason: '물어보기 미안해서요' },
  { name: '윤*서', reason: '바쁘실 것 같아서요' },
  { name: '조*린', reason: '나만 묻는 것 같아서요' },
  { name: '한*민', reason: '제대로 들어갔는지 몰라서요', reapplied: true },
  { name: '강*훈', reason: '명단 공지를 기다려 보려고요' },
  { name: '임*준', reason: '누구에게 물어야 할지 몰라서요' },
  { name: '권*희', reason: '됐겠지 하고 있어요' },
  { name: '송*아', reason: '확인할 곳이 없어서요' },
]

// 형광펜: 제목이 화면 아래쪽 20% 를 벗어나 다 보일 때 긋는다.
const MARK_ENTER = { threshold: 1, rootMargin: '0px 0px -20% 0px' }
// 목록: 화면 아래에서 15% 올라왔을 때 떠오른다.
const LIST_ENTER = { rootMargin: '0px 0px -15% 0px' }

// 연락하지 않은 신청자 구간: 문의 구간 바로 아래에서, 묻지 않아 운영진에게 보이지 않는 신청자를 보인다.
export default function HomeSilent() {
  const titleRef = useRef(null)
  const listRef = useRef(null)
  // 제목 둘째 줄의 형광펜과 목록의 등장. 둘 다 화면에 처음 들어올 때 한 번만 움직이고 그대로 둔다.
  const marked = useEnteredOnce(titleRef, MARK_ENTER)
  const listEntered = useEnteredOnce(listRef, LIST_ENTER)

  return (
    <section
      className={`home-silent${marked ? ' home-silent--marked' : ''}`}
      aria-labelledby='home-silent-title'
    >
      <div className='home-container'>
        <h2 ref={titleRef} id='home-silent-title' className='home-section-title'>
          <span className='home-silent__title-line'>문의한 신청자가</span>{' '}
          <span className='home-silent__title-line'>
            <span className='home-silent__mark'>전부가 아니에요</span>
          </span>
        </h2>
        <p className='home-silent__lead'>묻지 못하고 기다리는 신청자가 있어요.</p>

        {/* 예시 그림이라 화면 낭독기에서는 숨긴다. 뜻은 제목과 위 문장이 전한다. */}
        <ul
          ref={listRef}
          className={`home-silent__list${listEntered ? '' : ' home-silent__list--waiting'}`}
          aria-hidden='true'
        >
          {SILENT_APPLICANTS.map((applicant) => (
            <li key={applicant.name} className='home-chat__row home-chat__row--silent'>
              <span className='home-chat__avatar home-chat__avatar--silent' />
              <span className='home-chat__text'>
                <span className='home-chat__name'>{applicant.name}</span>
                <span className='home-chat__preview'>{applicant.reason}</span>
              </span>
              <span
                className={`home-silent__status${applicant.reapplied ? ' home-silent__status--reapplied' : ''}`}
              >
                {applicant.reapplied ? '다시 신청' : '기다리는 중'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
