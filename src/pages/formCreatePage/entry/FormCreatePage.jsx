import './FormCreatePage.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import EventInput from '../../../components/eventInput/EventInput'
import EventButton from '../../../components/eventButton/EventButton'
import { toast } from 'sonner'
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import {
  createFormEvent,
  GOOGLE_PERMISSION_REQUIRED_CODE,
} from '../apis/createFormEvent'
import CreateNotice from '../../../components/createNotice/CreateNotice'
import CreateLoadingOverlay from '../../../components/createLoading/CreateLoadingOverlay'
import GooglePermissionModal from '../component/GooglePermissionModal'
import {
  consumeGoogleConsentDraft,
  saveGoogleConsentRequest,
} from '../../../utils/googleConsentStorage'

const FormCreateGuide = lazy(() => import('../component/FormCreateGuide'))

const FORM_NOTICES = [
  {
    title: '신청서를 만든 뒤에도 이 질문들의 이름은 그대로 두세요',
    description: '자동 생성된 조회 항목의 이름을 폼에서 바꾸면 정상적으로 조회되지 않을 수 있습니다.',
  },
  {
    title: '조회 항목의 타입은 변경해도 괜찮아요',
    description: '자동 생성된 항목의 타입을 바꿔도 정상적으로 조회할 수 있습니다.',
  },
  {
    title: '생성된 폼은 자유롭게 꾸밀 수 있어요',
    description: '폼 제목과 설명, 직접 추가한 질문은 자유롭게 수정할 수 있습니다.',
  },
  {
    title: '하이픈·띄어쓰기·대소문자는 달라도 조회돼요',
    description:
      '신청서 응답과 조회 입력의 하이픈(-), 띄어쓰기, 영문 대소문자가 달라도 조회됩니다. 단, 자릿수가 다른 값(예: 990101과 19990101)은 다르게 인식됩니다.',
  },
]

export default function FormCreatePage() {
  const [eventTitle, setEventTitle] = useState('')
  const [selectedFields, setSelectedFields] = useState(['', '', ''])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPermissionModalOpen, setIsPermissionModalOpen] = useState(false)
  // 생성 중 막: 'idle'(없음) → 'creating'(요청 중) → 'created'(완성 장면 재생 후 이동)
  const [loadingStatus, setLoadingStatus] = useState('idle')
  // 완성 장면이 끝난 뒤 할 이동
  const finishCreateRef = useRef(null)

  const navigate = useNavigate()
  const location = useLocation()
  // 테마는 AdminLayout 이 Outlet 으로 넘긴다. 그 밖에서 그리면 라이트로 둔다.
  const theme = useOutletContext()?.theme === 'dark' ? 'dark' : 'light'

  useEffect(() => {
    const savedDraft = consumeGoogleConsentDraft()

    if (savedDraft) {
      if (typeof savedDraft.eventTitle === 'string') {
        setEventTitle(savedDraft.eventTitle)
      }

      if (Array.isArray(savedDraft.selectedFields)) {
        const restoredFields = savedDraft.selectedFields
          .slice(0, 3)
          .map((field) => (typeof field === 'string' ? field : ''))

        setSelectedFields([...restoredFields, '', '', ''].slice(0, 3))
      }
    }

    const consentStatus = new URLSearchParams(location.search).get('googleConsent')

    if (consentStatus === 'success') {
      toast.success('Google 권한 설정을 확인했습니다. 이벤트 생성을 다시 눌러주세요.')
      navigate('/newform', { replace: true })
    } else if (consentStatus === 'denied') {
      toast.error('Google 권한이 허용되지 않아 폼을 생성할 수 없습니다.')
      navigate('/newform', { replace: true })
    }
  }, [location.search, navigate])

  const trimmedTitle = eventTitle.trim()
  // 실제 입력된 필드만 추출
  const validFields = selectedFields.map((v) => v.trim()).filter((v) => v !== '')

  const isValid =
    trimmedTitle.length > 0 &&
    validFields.length >= 2 &&
    validFields.length <= 3 &&
    new Set(validFields).size === validFields.length // 중복 방지

  const handleFieldChange = (index, value) => {
    const nextFields = [...selectedFields]
    nextFields[index] = value
    setSelectedFields(nextFields)
  }

  // 입력값을 검사한 뒤 바로 생성 요청을 보낸다. 실패하면 입력값을 유지해 바로 다시 시도할 수 있게 한다.
  const handleCreateForm = async () => {
    if (isSubmitting) return

    if (!isValid) {
      toast.error('이벤트 이름과 신청자에게 받을 정보 2개 이상을 중복 없이 입력해주세요.', {
        duration: 2000,
      })
      return
    }

    // 성공하면 완성 장면 뒤 화면을 옮기므로 버튼을 되돌리지 않는다.
    let created = false
    try {
      setIsSubmitting(true)
      setLoadingStatus('creating')

      const response = await createFormEvent({
        eventTitle: trimmedTitle,
        searchColumns: validFields,
      })
      // 응답의 eventId 는 JS 숫자로 다 담기지 않는 큰 값이라 끝자리가 달라진다. 카드는 폼 주소로 찾는다.
      const createdFormUrl = response?.data?.formUrl

      // 대시보드가 방금 만든 카드를 강조하고 안내 말풍선을 띄운다. 완성 장면의 "만들어졌어요!"와 그 안내가 완료 토스트를 대신한다.
      created = true
      finishCreateRef.current = createdFormUrl
        ? () =>
            navigate('/dashboard', {
              state: { createdForm: { formUrl: createdFormUrl, searchColumns: validFields } },
            })
        : () => navigate('/dashboard')
      setLoadingStatus('created')
    } catch (err) {
      setLoadingStatus('idle')

      if (err?.errorCode === GOOGLE_PERMISSION_REQUIRED_CODE) {
        setIsPermissionModalOpen(true)
        return
      }

      const message = err?.message || '이벤트 생성에 실패했습니다.'
      toast.error(message, { duration: 2000 })
    } finally {
      if (!created) setIsSubmitting(false)
    }
  }

  const handlePermissionConfirm = () => {
    saveGoogleConsentRequest({ eventTitle, selectedFields })
    window.location.href = `${import.meta.env.VITE_SERVER_DOMAIN}/oauth2/authorization/google?reauthorize=true`
  }

  return (
    <div className='formCreate'>
      <CreateLoadingOverlay
        status={loadingStatus}
        theme={theme}
        onFinish={() => finishCreateRef.current?.()}
      />
      <div className='formCreate-container' inert={loadingStatus !== 'idle'}>
        <div className='formCreate-header'>
          <div className='formCreate-title'>새 이벤트 생성 - FORM</div>
          <p className='formCreate-description'>
            이벤트를 만들면 내 Google 드라이브에 신청서(Google Form)가 새로 생겨요. 신청자는 신청서를 낸
            뒤 조회 링크에서 신청됐는지 확인해요.
          </p>
        </div>

        <section className='formCreate-preview' aria-labelledby='formCreate-preview-title'>
          {/*<div className='formCreate-preview__header'>*/}
          {/*  <h2 id='formCreate-preview-title' className='formCreate-preview__title'>*/}
          {/*    폼 생성 미리보기*/}
          {/*  </h2>*/}
          {/*</div>*/}
          <Suspense fallback={<div className='formCreate-guide' />}>
            <FormCreateGuide />
          </Suspense>
        </section>

        <div className='formCreate-notice'>
          <CreateNotice title='확인해주세요' items={FORM_NOTICES} />
        </div>

        <h2 className='formCreate-inputDivider'>Form 정보</h2>

        <div className={`formCreate-name ${trimmedTitle ? 'formCreate-name--filled' : ''}`}>
          <EventInput
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            info='신청서 제목으로도 쓰여요. 제목은 나중에 Google Forms에서 바꿀 수 있어요.'
          />
        </div>

        <div className='formCreate-field'>
          <div className='formCreate-field__header'>
            <div className='formCreate-field__title'>
              <div className='formCreate-field__title--title'>신청자에게 받을 정보</div>
              <div className='formCreate-field__title--notice'>2개 이상 입력 필수</div>
            </div>

            <div className='formCreate-field__infoBox'>
              <div className='formCreate-field__info'>
                여기 적은 항목이 신청서의 필수 질문이 돼요. 신청자는 조회할 때 같은 값을 입력해요.
              </div>
            </div>

            <div className='formCreate-field__field'>
              <div className='formCreate-fieldInputRow'>
                {['정보 1', '정보 2', '정보 3'].map((label, index) => (
                  <div key={label} className='formCreate-fieldInput'>
                    <div className='formCreate-fieldInput__label'>{label}</div>
                    <div className='formCreate-fieldInput__box'>
                      <input
                        className={`formCreate-fieldInput__input ${
                          selectedFields[index].trim() ? 'formCreate-fieldInput__input--filled' : ''
                        }`}
                        placeholder={['ex) 이름', 'ex) 학번 또는 사번', 'ex) 전화번호'][index]}
                        value={selectedFields[index]}
                        onChange={(e) => handleFieldChange(index, e.target.value)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className='formCreate-button'>
          <EventButton
            variant='navy'
            text={isSubmitting ? '생성 중...' : '이벤트 생성'}
            onClick={handleCreateForm}
            disabled={isSubmitting}
            isLoading={isSubmitting}
          />
        </div>
      </div>

      <GooglePermissionModal
        isOpen={isPermissionModalOpen}
        onClose={() => setIsPermissionModalOpen(false)}
        onConfirm={handlePermissionConfirm}
      />
    </div>
  )
}
