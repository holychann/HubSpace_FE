// 대시보드 그림은 흰 바탕이 있어 다크 테마에서 흰 네모가 보인다. 바깥 흰 부분만 투명하게 만든 그림을 쓴다.
import formIllustration from '../../../assets/guide/guide-image-form.png'
import fileIllustration from '../../../assets/dashboard/dashboard-image-csv.svg'
import googleSheetIcon from '../../../assets/create/create-google-sheet.png'
import ExternalIcon from '../../../assets/button/button-external.svg?react'
import FileSheetIcon from '../../../assets/button/button-file-sheet.svg?react'
// 아이콘은 테마에 따라 선 색을 바꾸도록 SVG 를 직접 그린다(색은 GuidePage.css).
import CopyViewIcon from '../../../assets/guide/guide-copy-view.svg?react'
import CopyApplyIcon from '../../../assets/guide/guide-copy-apply.svg?react'
import ArrowRightIcon from '../../../assets/guide/guide-arrow-right.svg?react'
import ArrowDownIcon from '../../../assets/guide/guide-arrow-down.svg?react'
import LinkIcon from '../../../assets/home/home-link.svg?react'
import CheckIcon from '../../../assets/create/create-check.svg?react'
import formLookupScreenshot from '../../../assets/guide/guide-lookup.jpg'
import formResultScreenshot from '../../../assets/guide/guide-result.jpg'
import fileLookupScreenshot from '../../../assets/guide/guide-lookup-file.jpg'
import fileResultScreenshot from '../../../assets/guide/guide-result-file.jpg'
// 다크 테마용은 같은 내용을 다크 조회 화면에서 같은 구도로 찍은 그림이다.
import formLookupDarkScreenshot from '../../../assets/guide/guide-lookup-dark.jpg'
import formResultDarkScreenshot from '../../../assets/guide/guide-result-dark.jpg'
import fileLookupDarkScreenshot from '../../../assets/guide/guide-lookup-file-dark.jpg'
import fileResultDarkScreenshot from '../../../assets/guide/guide-result-file-dark.jpg'
import {
  SHEET_CREATE_METHOD_COPY,
  SHEET_ROW_COPY,
  SHEET_SOURCE_COPY,
  SHEET_SYNC_COPY,
} from '../../../utils/sheetCopy'

// 이용 방법 단계마다 옆에 두는 화면 예시 (Figma 'Components – 이용 방법' 의 Guide Mockup).
// 실제 화면을 단순하게 옮긴 그림이라 누를 수 없고, 화면 낭독기에서는 GuidePage 가 통째로 숨긴다.

function Field({ label, value, placeholder = false }) {
  return (
    <div className='guide-field'>
      <span className='guide-field__label'>{label}</span>
      <span className={`guide-field__input${placeholder ? ' guide-field__input--placeholder' : ''}`}>{value}</span>
    </div>
  )
}

function EventNameCard({ value }) {
  return (
    <div className='guide-card'>
      <Field label='페이지 이름' value={value} />
    </div>
  )
}

function CopyLink({ variant, label, url }) {
  return (
    <div className={`guide-link guide-link--${variant}`}>
      <div className='guide-link__text'>
        <span className='guide-link__label'>{label}</span>
        <span className='guide-link__url'>{url}</span>
      </div>
      <span className='guide-link__icon'>
        {variant === 'view' ? <CopyViewIcon /> : <CopyApplyIcon />}
      </span>
    </div>
  )
}

// 마지막 반영 시각, 시트를 여는 링크, 반영 버튼(SheetSyncRow). 대시보드 카드의 맨 아래에 있다.
function SheetRow({ syncedAt }) {
  return (
    <div className='guide-sheet'>
      <span className='guide-sheet__time'>{SHEET_ROW_COPY.syncedAt(syncedAt)}</span>
      <span className='guide-sheet__open'>
        {SHEET_ROW_COPY.open}
        <ExternalIcon />
      </span>
      <span className='guide-sheet__button'>{SHEET_ROW_COPY.sync}</span>
    </div>
  )
}

const EVENT_BADGES = { form: '폼', sheet: SHEET_ROW_COPY.badge, file: '파일' }

// 대시보드의 이벤트 카드. 파일 이벤트는 원본 파일명이, 시트 이벤트는 시트 이름과 시트 줄이 보이고 조회용 링크만 있다.
function EventCard({ type, title }) {
  const isForm = type === 'form'

  return (
    <div className='guide-card guide-card--outlined'>
      <p className='guide-event__title'>{title}</p>
      <div className='guide-badges'>
        <span className='guide-badge guide-badge--active'>활성</span>
        <span className={`guide-badge guide-badge--${type}`}>{EVENT_BADGES[type]}</span>
      </div>
      {type === 'file' && <p className='guide-event__file'>학생회비 납부자 명단.xlsx</p>}
      {type === 'sheet' && <p className='guide-event__file'>학생회비 납부 명단 / 납부 확인</p>}
      <p className='guide-event__meta'>{'2026.10.22  ·  조회 0회'}</p>
      <div className='guide-links'>
        <CopyLink variant='view' label='조회용 링크' url='https://listtofind.com/search?eventId=…' />
        {isForm && <CopyLink variant='apply' label='폼 링크' url='https://docs.google.com/forms/d/…' />}
      </div>
      {type === 'sheet' && <SheetRow syncedAt='10.22 14:30' />}
    </div>
  )
}

// 조회 화면 → 조회 결과. 데스크탑은 가로, 모바일은 세로로 놓고 화살표도 그에 맞춰 바꾼다.
// 스크린샷은 방식(폼·파일)과 테마마다 따로 찍어 두었다. 안내 문구와 결과 항목이 방식마다 다르다.
const LOOKUP_SCREENSHOTS = {
  form: {
    light: { lookup: formLookupScreenshot, result: formResultScreenshot },
    dark: { lookup: formLookupDarkScreenshot, result: formResultDarkScreenshot },
  },
  file: {
    light: { lookup: fileLookupScreenshot, result: fileResultScreenshot },
    dark: { lookup: fileLookupDarkScreenshot, result: fileResultDarkScreenshot },
  },
}

function LookupFlow({ type, theme }) {
  const screenshots = LOOKUP_SCREENSHOTS[type][theme === 'dark' ? 'dark' : 'light']

  return (
    <div className='guide-compare'>
      <div className='guide-shot'>
        <span className='guide-shot__label'>조회 화면</span>
        <div className='guide-shot__frame guide-shot__frame--lookup'>
          <img src={screenshots.lookup} alt='' loading='lazy' decoding='async' />
        </div>
      </div>
      <div className='guide-compare__arrow'>
        <span className='guide-compare__arrow-right'>
          <ArrowRightIcon />
        </span>
        <span className='guide-compare__arrow-down'>
          <ArrowDownIcon />
        </span>
      </div>
      <div className='guide-shot'>
        <span className='guide-shot__label'>조회 결과</span>
        <div className='guide-shot__frame guide-shot__frame--result'>
          <img src={screenshots.result} alt='' loading='lazy' decoding='async' />
        </div>
      </div>
    </div>
  )
}

/* Google Forms */

export function FormNewEventMockup() {
  return (
    <div className='guide-card guide-card--outlined'>
      <p className='guide-modal__title'>새 조회 페이지 생성</p>
      <p className='guide-modal__description'>생성할 페이지 형식을 선택하세요</p>
      <div className='guide-choices'>
        <div className='guide-choice guide-choice--form'>
          <img className='guide-choice__image guide-choice__image--form' src={formIllustration} alt='' />
          <span className='guide-choice__name'>Google Form으로 만들기</span>
          <span className='guide-choice__description'>응답이 조회 페이지에 자동 연결</span>
        </div>
        <div className='guide-choice guide-choice--sheet'>
          <img
            className='guide-choice__image guide-choice__image--sheet'
            src={googleSheetIcon}
            alt=''
          />
          <span className='guide-choice__name'>{SHEET_CREATE_METHOD_COPY.title}</span>
          <span className='guide-choice__description'>{SHEET_CREATE_METHOD_COPY.description}</span>
        </div>
        <div className='guide-choice guide-choice--file'>
          <img className='guide-choice__image guide-choice__image--file' src={fileIllustration} alt='' />
          <span className='guide-choice__name'>파일로 만들기</span>
          <span className='guide-choice__description'>가진 명단을 조회 페이지로</span>
        </div>
      </div>
    </div>
  )
}

export function FormFieldsMockup() {
  return (
    <>
      <EventNameCard value='컴공 미리배움터 신청' />
      <div className='guide-card'>
        <p className='guide-card__title'>신청자에게 받을 정보</p>
        <p className='guide-card__required'>2개 이상 입력 필수</p>
        <div className='guide-notice'>
          <p>여기 적은 항목이 신청서의 필수 질문이 돼요.</p>
          <p className='guide-notice__warning'>생성 후 항목명을 유지해주세요.</p>
        </div>
        <div className='guide-fields'>
          <Field label='정보 1' value='이름' />
          <Field label='정보 2' value='생년월일(8자리)' />
          <Field label='정보 3' value='ex) 전화번호' placeholder />
        </div>
      </div>
    </>
  )
}

export function FormCreateMockup() {
  return (
    <>
      <div className='guide-card'>
        <p className='guide-card__title'>신청자에게 받을 정보</p>
        <Field label='정보 1' value='이름' />
        <Field label='정보 2' value='생년월일(8자리)' />
      </div>
      <span className='guide-mock-button'>페이지 생성</span>
    </>
  )
}

export function FormEventCardMockup() {
  return <EventCard type='form' title='컴공 미리배움터 신청' />
}

// Google Forms 편집 화면의 오른쪽 위. 링크 아이콘에 마우스를 올리면 뜨는 이름표까지 옮겼다.
export function FormPublishMockup() {
  return (
    <>
      <div className='guide-shot'>
        <span className='guide-shot__label'>게시하기 전</span>
        <div className='guide-card guide-forms-bar'>
          <span className='guide-forms-bar__title'>컴공 미리배움터 신청</span>
          <span className='guide-forms-bar__link'>
            <LinkIcon />
          </span>
          <span className='guide-forms-bar__button'>게시</span>
        </div>
      </div>
      <div className='guide-shot'>
        <span className='guide-shot__label'>게시한 뒤</span>
        <div className='guide-card guide-forms-bar guide-forms-bar--published'>
          <span className='guide-forms-bar__title'>컴공 미리배움터 신청</span>
          <span className='guide-forms-bar__link'>
            <LinkIcon />
            <span className='guide-forms-bar__tooltip'>응답자 링크 복사</span>
          </span>
          <span className='guide-forms-bar__button'>게시됨</span>
        </div>
      </div>
    </>
  )
}

export function FormLookupMockup({ theme }) {
  return <LookupFlow type='form' theme={theme} />
}

// 명단 표. 구글 시트와 파일 업로드가 함께 쓴다.
function RosterCard({ name, caption }) {
  return (
    <div className='guide-card guide-card--compact'>
      <p className='guide-roster__name'>{name}</p>
      <div className='guide-roster'>
        <table className='guide-roster__table'>
          <colgroup>
            <col className='guide-roster__col--name' />
            <col className='guide-roster__col--id' />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>이름</th>
              <th>학번(두 자리)</th>
              <th>납부</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>김허브</td>
              <td>24</td>
              <td>완료</td>
            </tr>
            <tr>
              <td>이공간</td>
              <td>22</td>
              <td>미납</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className='guide-card__caption'>{caption}</p>
    </div>
  )
}

/* Google 시트 */

export function SheetRosterMockup() {
  return (
    <RosterCard
      name={
        <>
          <img className='guide-sheet__icon' src={googleSheetIcon} alt='' />
          학생회비 납부 명단
        </>
      }
      caption='1행은 항목 이름, 2행부터 신청자 정보를 적어요.'
    />
  )
}

// 시트와 탭을 고른 모습(SheetSourcePicker)
export function SheetPickMockup() {
  return (
    <>
      <EventNameCard value='학생회비 납부 여부 조회' />
      <div className='guide-card'>
        <p className='guide-card__title'>{SHEET_SOURCE_COPY.title}</p>
        <div className='guide-source'>
          <div className='guide-source__sheet'>
            <img className='guide-sheet__icon' src={googleSheetIcon} alt='' />
            <span className='guide-source__name'>학생회비 납부 명단</span>
            <span className='guide-upload__action'>
              <span className='guide-upload__action--desktop'>{SHEET_SOURCE_COPY.changeSheet}</span>
              <span className='guide-upload__action--mobile'>
                {SHEET_SOURCE_COPY.changeSheetMobile}
              </span>
            </span>
          </div>
          <div className='guide-source__tabs'>
            <span className='guide-source__tab guide-source__tab--selected'>
              <CheckIcon />
              납부 확인
            </span>
            <span className='guide-source__tab'>환불 요청</span>
            <span className='guide-source__count'>{SHEET_SOURCE_COPY.rowCount(248)}</span>
          </div>
        </div>
      </div>
    </>
  )
}

export function SheetEventCardMockup() {
  return <EventCard type='sheet' title='학생회비 납부 여부 조회' />
}

export function SheetSyncMockup() {
  return (
    <>
      <div className='guide-shot'>
        <span className='guide-shot__label'>반영하기 전</span>
        <div className='guide-card'>
          <SheetRow syncedAt='10.22 14:30' />
        </div>
      </div>
      <div className='guide-shot'>
        <span className='guide-shot__label'>반영한 뒤</span>
        <div className='guide-card'>
          <SheetRow syncedAt='10.25 09:10' />
          <p className='guide-sheet__result'>
            <CheckIcon />
            {SHEET_SYNC_COPY.success(249)}
          </p>
        </div>
      </div>
    </>
  )
}

/* 파일 업로드 */

export function FileRosterMockup() {
  return (
    <RosterCard
      name='학생회비 납부자 명단.xlsx'
      caption='첫 행은 항목명, 다음 행부터 신청자 정보를 넣어요.'
    />
  )
}

export function FileUploadMockup() {
  return (
    <>
      <EventNameCard value='학생회비 납부 여부 조회' />
      <div className='guide-card'>
        <p className='guide-card__title'>데이터 파일</p>
        {/* 실제 업로드 영역(CsvFileUpload)의 파일 선택됨 상태 */}
        <div className='guide-upload'>
          <span className='guide-upload__icon'>
            <FileSheetIcon width={18} height={18} />
          </span>
          <span className='guide-upload__copy'>
            <span className='guide-upload__file'>학생회비 납부자 명단.xlsx</span>
            <span className='guide-upload__status'>파일을 읽었어요</span>
          </span>
          <span className='guide-upload__action'>
            <span className='guide-upload__action--desktop'>파일 변경</span>
            <span className='guide-upload__action--mobile'>변경</span>
          </span>
        </div>
      </div>
    </>
  )
}

// 드롭다운의 ⌄ 는 Figma 처럼 글자 뒤 두 칸을 띄워 붙인다.
export function FileColumnsMockup() {
  return (
    <div className='guide-card'>
      <p className='guide-card__title'>조회에 사용할 정보</p>
      <p className='guide-card__required'>2개 이상 필수</p>
      <div className='guide-fields'>
        <Field label='정보 1' value='이름  ⌄' />
        <Field label='정보 2' value='학번(두 자리)  ⌄' />
        <Field label='정보 3' value='선택  ⌄' placeholder />
      </div>
      <p className='guide-card__title'>조회 결과에 표시할 정보</p>
      <p className='guide-card__caption'>선택 사항 · 결과에 보여줄 정보를 골라요.</p>
      <span className='guide-field__input guide-field__input--display'>{'1개 선택됨  ⌄'}</span>
      <span className='guide-badge guide-badge--chip'>{'납부  ×'}</span>
    </div>
  )
}

export function FileEventCardMockup() {
  return <EventCard type='file' title='학생회비 납부 여부 조회' />
}

export function FileLookupMockup({ theme }) {
  return <LookupFlow type='file' theme={theme} />
}
