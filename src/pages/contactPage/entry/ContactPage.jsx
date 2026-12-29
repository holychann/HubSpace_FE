import { useId, useRef } from 'react'
import { toast } from 'sonner'
import '../../homePage/entry/HomePage.css'
import './ContactPage.css'
import Header from '../../../components/header/Header'
import { usePublicSession } from '../../homePage/utils/publicSession'
import { useHomeTheme } from '../../homePage/utils/homeTheme'
import useExpandMotion from '../../../utils/useExpandMotion'
import ChevronIcon from '../../../assets/contact/contact-chevron.svg?react'

const CONTACT_EMAIL = 'holy_chan@naver.com'

// 처음 쓰는 운영자가 만들기 전부터 공유한 뒤까지 막히는 순서대로 둔다.
// question 은 모바일에서 줄을 나눌 단위다. 데스크탑에서는 한 줄로 이어 쓴다.
const FAQS = [
  {
    question: ['어떤 방식으로', '만들어야 하나요?'],
    answer:
      '신청을 새로 받는다면 Google Form으로 만드세요. 학생회비 납부 명단처럼 정리된 자료가 있다면, Google 스프레드시트는 스프레드시트로, 엑셀 파일은 파일로 만드세요. 이미 만들어 둔 Google Form은 연결할 수 없으니, 응답을 엑셀 파일(.xlsx)로 내려받아 올려 주세요.',
  },
  {
    question: ['Google 권한을 허용해도 괜찮나요?'],
    answer:
      'Google Form을 만들고 응답을 가져오거나, 직접 고른 Google 스프레드시트를 읽는 데만 사용해요. 그 밖의 폼이나 드라이브 파일은 열어 보지 않고, 고른 시트도 고치지 않아요. 파일로 만들 때는 이 권한을 쓰지 않아요.',
  },
  {
    question: ['신청자가 다른 사람의 정보도', '볼 수 있나요?'],
    answer:
      '명단 전체는 보이지 않고, 조회 항목을 모두 맞게 입력한 한 사람의 결과만 나와요. 그 값을 아는 다른 사람도 조회할 수 있으니, 전화번호나 생년월일처럼 남이 알기 어려운 항목을 함께 넣어 주세요.',
  },
  {
    // 대시보드의 폼 링크는 편집 주소이고, 폼은 Google Forms 에서 게시해야 신청자가 열 수 있다.
    question: ['신청자에게 어떤 링크를 보내나요?'],
    answer:
      '신청 결과를 알려줄 때는 조회용 링크를 보내세요. 신청자는 로그인 없이 확인할 수 있어요. Google Form으로 신청을 받을 때는 대시보드의 폼 링크를 열어 폼을 게시한 뒤, Google Forms에서 응답자 링크를 복사해 보내세요.',
  },
  {
    question: ['조회 페이지는 언제까지 열려 있나요?'],
    answer:
      '만든 지 30일이 지나면 자동으로 종료되고, 그 전에 직접 종료할 수도 있어요. 기간은 늘릴 수 없지만, 직접 종료한 페이지는 원래 자동 종료일까지 ‘종료된 페이지’에서 복구할 수 있어요. 더 오래 필요하면 새 페이지를 만들어 새 링크를 공유해 주세요.',
  },
]

// <details> 는 열고 닫을 때 높이를 애니메이션할 수 없어서 버튼과 펼침 영역으로 만든다.
// 펼침 애니메이션은 useExpandMotion 이 그린다. 닫힌 답은 inert 로 화면 낭독기와 탭 이동에서 뺀다.
function FaqItem({ question, answer }) {
  const { rootRef, isOpen: open, isShown, toggle } = useExpandMotion()
  const answerId = useId()

  return (
    <div
      ref={rootRef}
      className={`contact-faq__item${open ? ' contact-faq__item--open' : ''}${isShown ? ' contact-faq__item--shown' : ''}`}
    >
      <button
        type='button'
        className='contact-faq__question'
        aria-expanded={open}
        aria-controls={answerId}
        onClick={toggle}
      >
        <span className='contact-faq__question-text'>
          {question.map((line, index) => (
            <span key={line} className='contact__mobile-line'>
              {index > 0 && ' '}
              {line}
            </span>
          ))}
        </span>
        <ChevronIcon className='contact-faq__icon' aria-hidden='true' />
      </button>
      <div id={answerId} className='contact-faq__panel' inert={!open} data-expand-panel>
        <div className='contact-faq__panel-inner'>
          <p className='contact-faq__answer'>{answer}</p>
        </div>
      </div>
      {/* 구분선은 펼칠 때 아래 내용과 함께 내려오도록 항목 테두리 대신 별도 요소로 둔다. */}
      <span className='contact-faq__divider' aria-hidden='true' />
    </div>
  )
}

// 문의하기 화면 (Figma 'Contact v3'). 로그인 없이 보이며, 헤더는 홈과 같다.
// 홈의 스크롤 영역·버튼 스타일을 그대로 쓰려고 루트에 home 클래스를 함께 둔다.
export default function ContactPage() {
  const { hasSession, handleStart } = usePublicSession()
  // 홈과 같은 테마를 쓴다(기기 설정, 홈 푸터 스위치로 고른 값).
  const { theme, preference, changePreference } = useHomeTheme()
  const emailRef = useRef(null)

  // 복사에 실패하면(권한 거부, http 등) 주소 글자를 선택해 두어 바로 직접 복사할 수 있게 한다.
  const selectEmail = () => {
    const range = document.createRange()
    range.selectNodeContents(emailRef.current)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
  }

  const handleCopy = () => {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(CONTACT_EMAIL))
      .then(() => toast.success('이메일 주소를 복사했어요.'))
      .catch((err) => {
        selectEmail()
        toast.error('복사하지 못했어요. 선택된 주소를 직접 복사해 주세요.')
        console.error('복사 실패:', err)
      })
  }

  return (
    <div className='home contact' data-theme={theme}>
      <Header
        hasSession={hasSession}
        onStart={handleStart}
        themePreference={preference}
        onThemeChange={changePreference}
      />

      <main className='contact__body'>
        <div className='contact__main'>
          <div className='contact__intro'>
            <h1 className='contact__title'>문의하기</h1>
            <p className='contact__lead'>
              <span className='contact__line'>궁금한 점을 먼저 확인해 보세요.</span>{' '}
              <span className='contact__line'>해결되지 않았다면 이메일로 알려주세요.</span>
            </p>
          </div>

          <section className='contact-faq' aria-labelledby='contact-faq-title'>
            <h2 id='contact-faq-title' className='contact-faq__title'>
              자주 묻는 질문
            </h2>
            {/* 항목마다 따로 열고 닫는다. */}
            <div className='contact-faq__list'>
              {FAQS.map(({ question, answer }) => (
                <FaqItem key={question.join(' ')} question={question} answer={answer} />
              ))}
            </div>
          </section>

          <section className='contact-email' aria-labelledby='contact-email-title'>
            <div className='contact-email__intro'>
              <h2 id='contact-email-title' className='contact-email__title'>
                해결되지 않았나요?
              </h2>
              <p className='contact-email__description'>
                <span className='contact__mobile-line'>ListToFind(리스트투파인드)의 오류나</span>{' '}
                <span className='contact__mobile-line'>개선 의견을 이메일로 보내주세요.</span>
              </p>
            </div>

            <div className='contact-email__address'>
              <span ref={emailRef} className='contact-email__email'>
                {CONTACT_EMAIL}
              </span>
            </div>

            {/* 데스크탑은 웹 메일을 주로 써서 mailto 로 메일 앱을 열면 설정 창만 뜨기 쉽다.
                주소를 복사해 각자 쓰는 메일에 붙여 넣게 하고, 결과는 토스트로 알린다. */}
            <div className='contact-email__actions'>
              <button type='button' className='home-button home-button--primary contact-email__button' onClick={handleCopy}>
                이메일 주소 복사
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
