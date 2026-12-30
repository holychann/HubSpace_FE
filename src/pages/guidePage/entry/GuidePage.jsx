import { useState } from 'react'
import { Link } from 'react-router-dom'
import '../../homePage/entry/HomePage.css'
import './GuidePage.css'
import Header from '../../../components/header/Header'
import { usePublicSession } from '../../homePage/utils/publicSession'
import { useHomeTheme } from '../../homePage/utils/homeTheme'
import MethodTabs from '../../homePage/component/MethodTabs'
import FileIcon from '../../../assets/home/home-file.svg?react'
import FormIcon from '../../../assets/home/home-form.svg?react'
import GoogleIcon from '../../../assets/home/home-google.svg?react'
import SheetIcon from '../../../assets/guide/guide-sheet.svg?react'
import {
  FileColumnsMockup,
  FileEventCardMockup,
  FileLookupMockup,
  FileRosterMockup,
  FileUploadMockup,
  FormCreateMockup,
  FormEventCardMockup,
  FormFieldsMockup,
  FormLookupMockup,
  FormNewEventMockup,
  FormPublishMockup,
  SheetEventCardMockup,
  SheetPickMockup,
  SheetRosterMockup,
  SheetSyncMockup,
} from '../component/GuideMockups'

// 조회 항목을 고르는 단계(세 방식 공통)의 안내. 만들기 화면의 '확인해주세요'에서 옮겨 왔고, 알려 주는 곳은 여기뿐이다.
const LOOKUP_MATCH_NOTE =
  '신청자가 띄어쓰기나 하이픈(-), 대소문자를 다르게 입력해도 조회돼요. 단, 990101과 19990101처럼 자릿수가 다르면 다른 값으로 인식해요.'

// 대시보드의 폼 링크는 Google Form 편집 주소라, 신청자에게 공유하는 링크가 아니라 폼을 고치는 링크로 안내한다.
// API 로 만든 폼은 게시 전 상태로 생긴다(2026-06-30 이후 Google 정책). 운영자가 게시해야 신청자가 열 수 있다.
const METHODS = [
  {
    type: 'form',
    title: 'Google Forms',
    Icon: FormIcon,
    description: '새로 들어오는 응답을 반영하며 신청을 받아요.',
    steps: [
      {
        title: '새 조회 페이지를 만드세요',
        body: '대시보드의 ‘새 페이지’에서 ‘Google Form으로 만들기’를 선택하세요.',
        note: 'ListToFind에서 새 Google Form을 만들어요.',
        Mockup: FormNewEventMockup,
      },
      {
        title: '조회에 사용할 정보를 정하세요',
        body: '페이지 이름을 적고 이름·생년월일처럼 신청자가 조회할 때 입력할 항목을 정하세요.',
        note: `서로 다른 항목을 2~3개 입력하세요. ${LOOKUP_MATCH_NOTE}`,
        Mockup: FormFieldsMockup,
      },
      {
        title: '폼을 생성하세요',
        body: '‘페이지 생성’을 누르세요. Google 권한 안내가 나타나면 허용한 뒤 다시 생성해주세요.',
        note: '생성된 폼에서는 조회에 쓰는 질문의 항목명을 유지해주세요.',
        Mockup: FormCreateMockup,
      },
      {
        title: '두 링크의 용도를 확인하세요',
        body: '폼 링크는 폼 내용을 수정하거나 설명을 추가할 때, 조회용 링크는 신청자가 신청 내역을 확인할 때 사용돼요.',
        Mockup: FormEventCardMockup,
      },
      {
        title: '폼을 게시하세요',
        body: '폼 링크를 열고 오른쪽 위 ‘게시’를 누르세요. 게시한 뒤 ‘응답자 링크 복사’로 신청자에게 보낼 링크를 가져오세요.',
        note: '게시하기 전에는 신청자가 폼을 열 수 없어요. 응답할 수 있는 사람은 ‘링크가 있는 모든 사용자’로 두세요.',
        Mockup: FormPublishMockup,
      },
      {
        title: '직접 조회한 뒤 공유하세요',
        body: '응답자 링크로 테스트 응답을 제출하고, 같은 이름·생년월일로 조회하세요. 성공 결과를 확인한 뒤 응답자 링크와 조회용 링크를 공유하세요.',
        note: '응답 반영에 시간이 걸릴 수 있어요. 조회되지 않으면 잠시 후 다시 확인해주세요.',
        Mockup: FormLookupMockup,
      },
    ],
  },
  {
    type: 'sheet',
    title: 'Google 시트',
    Icon: SheetIcon,
    description: '쓰고 있는 시트를 연결하고, 시트를 고친 뒤 버튼으로 반영해요.',
    // 조회 항목을 고르는 칸과 신청자가 보는 조회 화면은 파일로 만들 때와 같아 그 예시를 함께 쓴다.
    steps: [
      {
        title: '명단이 있는 시트를 준비하세요',
        body: 'Google 스프레드시트의 1행에 항목 이름을, 2행부터 신청자 정보를 적으세요. 이미 쓰고 있는 시트도 연결할 수 있어요.',
        note: '드라이브에 올린 엑셀 파일은 연결할 수 없어요. Google 스프레드시트로 저장하거나 ‘파일로 만들기’를 이용해주세요.',
        Mockup: SheetRosterMockup,
      },
      {
        title: '시트와 탭을 고르세요',
        body: '‘새 페이지 → Google 스프레드시트로 만들기’에서 페이지 이름을 입력하고 ‘시트 선택’으로 준비한 시트를 고르세요. 탭이 여러 개면 조회에 쓸 탭도 고르세요.',
        note: 'Google 권한 안내가 나타나면 허용한 뒤 시트를 골라주세요. 시트는 읽기만 하고 고치지 않아요.',
        Mockup: SheetPickMockup,
      },
      {
        title: '조회 정보와 결과 정보를 고르세요',
        body: '이름과 학번은 조회할 때 입력할 정보로, 납부는 조회 결과에 표시할 정보로 선택하세요.',
        note: `조회 항목은 2~3개가 필요해요. 결과 표시 항목은 선택 사항이에요. ${LOOKUP_MATCH_NOTE}`,
        Mockup: FileColumnsMockup,
      },
      {
        title: '페이지를 만들고 링크를 복사하세요',
        body: '미리보기를 확인하고 ‘페이지 생성’을 누르세요. 대시보드에서 조회용 링크를 복사할 수 있어요.',
        Mockup: SheetEventCardMockup,
      },
      {
        title: '직접 조회한 뒤 공유하세요',
        body: '시트에 있는 이름과 학번으로 조회하고, 선택한 납부 정보가 보이는지 확인하세요. 확인을 마치면 링크를 공유하세요.',
        note: '신청자는 로그인 없이 조회용 링크에서 확인할 수 있어요.',
        Mockup: FileLookupMockup,
      },
      {
        title: '시트를 고치면 ‘시트 내용 반영’을 누르세요',
        body: '시트를 고쳐도 조회 결과는 저절로 바뀌지 않아요. 대시보드의 카드나 상세정보에서 ‘시트 내용 반영’을 누르면 그때의 시트 내용으로 바뀌고, 마지막 반영 시각도 볼 수 있어요.',
        note: '숨긴 행과 필터로 가린 행도 함께 반영돼요. 시트나 탭, 조회 항목을 바꾸려면 상세정보에서 ‘다시 고르기’를 누르세요.',
        Mockup: SheetSyncMockup,
      },
    ],
  },
  {
    type: 'file',
    title: '파일 업로드',
    Icon: FileIcon,
    description: '준비된 명단을 올려 조회 링크를 만들어요.',
    steps: [
      {
        title: '명단 파일을 준비하세요',
        body: '이름·학번·납부 정보가 담긴 명단을 엑셀 파일(.xlsx, .xls)로 준비하세요.',
        note: '첫 행에는 항목명을 넣어주세요. 엑셀은 첫 번째 시트를 읽어요.',
        Mockup: FileRosterMockup,
      },
      {
        title: '파일을 업로드하세요',
        body: '‘새 페이지 → 파일로 만들기’에서 페이지 이름을 입력하고 준비한 명단을 올리세요.',
        note: '파일이 정상적으로 불러와졌는지 확인하세요.',
        Mockup: FileUploadMockup,
      },
      {
        title: '조회 정보와 결과 정보를 고르세요',
        body: '이름·학번은 조회할 때 입력할 정보로, 납부는 조회 결과에 표시할 정보로 선택하세요.',
        note: `조회 항목은 2~3개가 필요해요. 결과 표시 항목은 선택 사항이에요. ${LOOKUP_MATCH_NOTE}`,
        Mockup: FileColumnsMockup,
      },
      {
        title: '페이지를 만들고 링크를 복사하세요',
        body: '미리보기를 확인하고 ‘페이지 생성’을 누르세요. 대시보드에서 조회용 링크를 복사할 수 있어요.',
        Mockup: FileEventCardMockup,
      },
      {
        title: '명단의 정보로 조회해보세요',
        body: '명단에 있는 이름·학번으로 조회하고, 선택한 납부 정보가 보이는지 확인하세요. 확인을 마치면 링크를 공유하세요.',
        note: '신청자는 로그인 없이 조회용 링크에서 확인할 수 있어요.',
        Mockup: FileLookupMockup,
      },
    ],
  },
]

const getPanelId = (type) => `guide-panel-${type}`

// 이용 방법 화면 (Figma 'Guide v3'). 로그인 없이 보이며, 헤더는 홈과 같다.
// 홈의 스크롤 영역·버튼 스타일을 그대로 쓰려고 루트에 home 클래스를 함께 둔다.
export default function GuidePage() {
  const { hasSession, handleStart } = usePublicSession()
  // 홈과 같은 테마를 쓴다(기기 설정, 홈 푸터 스위치로 고른 값).
  const { theme, preference, changePreference } = useHomeTheme()
  const [activeIndex, setActiveIndex] = useState(0)
  const method = METHODS[activeIndex]

  return (
    <div className={`home guide guide--${method.type}`} data-theme={theme}>
      <Header
        hasSession={hasSession}
        onStart={handleStart}
        themePreference={preference}
        onThemeChange={changePreference}
      />

      <main className='guide__body'>
        <div className='guide__main'>
          <div className='guide__intro'>
            <h1 className='guide__title'>이용 방법</h1>
            <p className='guide__lead'>
              <span className='guide__mobile-line'>조회 페이지 생성부터 링크 공유까지,</span>{' '}
              <span className='guide__mobile-line'>순서대로 따라 해보세요.</span>
            </p>

            {/* 홈 Methods 와 같은 토글. 선택된 방식의 아이콘에 그 방식의 색이 들어간다. */}
            <MethodTabs
              methods={METHODS}
              activeIndex={activeIndex}
              onSelect={setActiveIndex}
              idPrefix='guide'
              getPanelId={getPanelId}
            />
          </div>

          {/* 고르지 않은 방식도 그려 두고 CSS 로 숨긴다. 미리 만든 HTML 에서 크롤러가 모든 방식의 글을 읽는다.
              hidden 속성은 본문을 뽑는 도구가 버릴 수 있어 쓰지 않는다. */}
          {METHODS.map(({ type, description, steps }, methodIndex) => (
            <div
              key={type}
              id={getPanelId(type)}
              className={`guide__panel${methodIndex === activeIndex ? '' : ' guide__panel--inactive'}`}
              role='tabpanel'
              aria-labelledby={`guide-tab-${type}`}
            >
              <p className='guide__method-description'>{description}</p>

              <ol className='guide-steps'>
                {steps.map((step, index) => (
                  <li key={step.title} className='guide-step'>
                    <div className='guide-step__text'>
                      <span className='guide-step__number' aria-hidden='true'>
                        0{index + 1}
                      </span>
                      <h2 className='guide-step__title'>{step.title}</h2>
                      <p className='guide-step__body'>{step.body}</p>
                      {step.note && <p className='guide-step__note'>{step.note}</p>}
                    </div>
                    {/* 실제 화면을 옮긴 예시라 화면 낭독기에서는 숨긴다. 할 일은 왼쪽 글이 모두 설명한다. */}
                    <div className='guide-mockup' aria-hidden='true'>
                      <step.Mockup theme={theme} />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}

          {/* 홈 첫 화면처럼 문구·버튼만 두고 배경 상자는 두지 않는다. */}
          <section className='guide-start' aria-labelledby='guide-start-title'>
            <h2 id='guide-start-title' className='guide-start__title'>
              <span className='guide-start__problem'>첫 조회 링크 만들기를</span>{' '}
              <span className='guide-start__solution'>ListToFind와 함께해요</span>
            </h2>
            <p className='guide-start__lead'>
              <span className='guide__mobile-line'>구글 로그인부터 조회 링크 생성까지</span>{' '}
              <span className='guide__mobile-line'>2분이면 가능해요.</span>
            </p>
            <div className='guide-start__actions'>
              <button
                type='button'
                className={`home-button home-button--primary${hasSession ? ' home-button--dashboard' : ''}`}
                onClick={handleStart}
              >
                {!hasSession && <GoogleIcon aria-hidden='true' />}
                {hasSession ? '대시보드로 이동' : 'Google 계정으로 시작하기'}
              </button>
              <Link to='/contact' className='guide-start__link'>
                도움이 필요하면 문의하기
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
