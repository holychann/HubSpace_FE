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
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import GooglePermissionModal from '../component/GooglePermissionModal'
import {
  consumeGoogleConsentDraft,
  saveGoogleConsentRequest,
} from '../../../utils/googleConsentStorage'
import { useLeaveGuard } from '../../../utils/useLeaveGuard'
import { shouldBlockFormCreateLeave } from '../utils/formCreateLeave'

const FormCreateGuide = lazy(() => import('../component/FormCreateGuide'))

const FORM_NOTICES = [
  {
    title: '폼 질문의 이름은 그대로 유지해주세요',
    description: '자동 생성된 폼 질문의 이름을 바꾸면 정상적으로 조회되지 않을 수 있습니다.',
  },
  {
    title: '폼 질문의 형식은 바꿔도 돼요',
    description: '자동 생성된 폼 질문의 형식을 바꿔도 정상적으로 조회할 수 있습니다.',
  },
  {
    title: '생성된 폼은 자유롭게 꾸미고 질문을 추가할 수 있어요',
    description: '폼 제목과 설명, 직접 추가한 질문은 자유롭게 수정할 수 있습니다.',
  },
  {
    title: '띄어쓰기나 하이픈(-), 대소문자가 달라도 조회돼요',
    description:
      '폼 응답과 조회 입력의 띄어쓰기, 하이픈(-), 영문 대소문자가 달라도 조회됩니다. 단, 자릿수가 다른 값(예: 990101과 19990101)은 다르게 인식됩니다.',
  },
  {
    title: '조회하면 받은 정보와 신청 완료 안내가 표시돼요',
    description: '신청자가 조회하면 아래에 적은 항목의 값과 신청 완료 안내가 함께 표시됩니다.',
  },
  {
    title: '페이지를 만들고 30일 후에 자동으로 종료돼요',
    description:
      '만료일이 지나면 조회가 자동으로 종료되며, 종료된 페이지는 종료된 페이지 목록에서 확인할 수 있습니다.',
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
      toast.success('Google 권한 설정을 확인했습니다. 페이지 생성을 다시 눌러주세요.')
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

  // 이름이나 받을 정보를 적은 뒤에는 실수로 화면을 떠나지 않게 한다. 생성 성공이 확정된 뒤에만 푼다.
  // Google 권한 화면에서 돌아와 주소의 쿼리만 지우는 이동(위 effect)은 shouldBlockFormCreateLeave 가 통과시킨다.
  const hasDraft = (trimmedTitle.length > 0 || validFields.length > 0) && loadingStatus !== 'created'
  const { blocker, allowLeaveRef } = useLeaveGuard(hasDraft, shouldBlockFormCreateLeave)

  const handleFieldChange = (index, value) => {
    const nextFields = [...selectedFields]
    nextFields[index] = value
    setSelectedFields(nextFields)
  }

  // 입력값을 검사한 뒤 바로 생성 요청을 보낸다. 실패하면 입력값을 유지해 바로 다시 시도할 수 있게 한다.
  const handleCreateForm = async () => {
    if (isSubmitting) return

    if (!isValid) {
      toast.error('페이지 이름과 신청자에게 받을 정보 2개 이상을 중복 없이 입력해주세요.', {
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
      finishCreateRef.current = () => {
        // 생성이 끝났으므로 이탈 확인 없이 옮긴다.
        allowLeaveRef.current = true
        navigate(
          '/dashboard',
          createdFormUrl
            ? { state: { createdForm: { formUrl: createdFormUrl, searchColumns: validFields } } }
            : undefined,
        )
      }
      setLoadingStatus('created')
    } catch (err) {
      setLoadingStatus('idle')

      if (err?.errorCode === GOOGLE_PERMISSION_REQUIRED_CODE) {
        setIsPermissionModalOpen(true)
        return
      }

      const message = err?.message || '조회 페이지 생성에 실패했습니다.'
      toast.error(message, { duration: 2000 })
    } finally {
      if (!created) setIsSubmitting(false)
    }
  }

  const handlePermissionConfirm = () => {
    saveGoogleConsentRequest({ eventTitle, selectedFields })
    // 입력값은 방금 저장했고 돌아오면 되살리므로, Google 권한 화면으로 떠날 때 브라우저 확인창을 띄우지 않는다.
    allowLeaveRef.current = true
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
          <div className='formCreate-title'>새 조회 페이지 생성 - FORM</div>
          <p className='formCreate-description'>
            조회 페이지를 만들면 내 Google 드라이브에 새로운 Form 파일이 생겨요. 신청자는 신청서를 낸
            뒤 조회 링크에서 신청됐는지 확인해요.
          </p>
        </div>

        <section className='formCreate-preview' aria-label='폼 생성 미리보기'>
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
                    <label
                      htmlFor={`formCreate-field-${index + 1}`}
                      className='formCreate-fieldInput__label'
                    >
                      {label}
                    </label>
                    <div className='formCreate-fieldInput__box'>
                      <input
                        id={`formCreate-field-${index + 1}`}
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
            text={isSubmitting ? '생성 중...' : '페이지 생성'}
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

      <ConfirmModal
        isOpen={blocker.state === 'blocked'}
        title='작성을 그만두고 나갈까요?'
        description='작성 중인 내용이 저장되지 않고 사라집니다.'
        cancelText='계속 작성'
        confirmText='나가기'
        variant='danger'
        onConfirm={() => blocker.proceed?.()}
        onClose={() => blocker.reset?.()}
      />
    </div>
  )
}
