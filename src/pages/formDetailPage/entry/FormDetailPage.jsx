// 레이아웃·'현재 설정' 카드·하단 버튼은 FILE 상세정보 화면과 같은 클래스를 쓰고, 여기에만 있는 '연결된 폼' 행만 따로 칠한다.
import '../../csvDetailPage/entry/CsvDetailPage.css'
import './FormDetailPage.css'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import EventButton from '../../../components/eventButton/EventButton'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import { runWork } from '../../../components/workOverlay/workOverlayStore'
import { Icon } from '../../../components/icon/Icon'
import CurrentSettingsSkeleton from '../../csvDetailPage/component/CurrentSettingsSkeleton'
import EventTitleRow from '../../csvDetailPage/component/EventTitleRow'
import SearchColumnsRow from '../../csvDetailPage/component/SearchColumnsRow'
import { fetchAdminEventDetail } from '../../csvDetailPage/apis/fetchAdminEventDetail'
import { updateEventTitle } from '../../csvDetailPage/apis/updateEventTitle'
import { updateSearchPlaceholders } from '../../csvDetailPage/apis/updateSearchPlaceholders'
import { getSettingTexts } from '../../csvDetailPage/utils/adminEventDetail'
import {
  getEditState,
  getRefreshToastMessage,
  getSuccessToastMessage,
  getWorkOverlayCopy,
  isPlaceholdersAlreadySaved,
  isTitleAlreadySaved,
  saveTitleAndPlaceholders,
  toSubmitError,
} from '../../csvDetailPage/utils/fileEventEdit'
import { usePlaceholderEdit } from '../../csvDetailPage/utils/usePlaceholderEdit'
import { toSafeHttpUrl } from '../../dashBoardPage/utils/formatStrings'
import { syncCachedEvent } from '../../../utils/eventListCache'
import { toSearchPlaceholders } from '../../../utils/searchPlaceholders'
import { useLeaveGuard } from '../../../utils/useLeaveGuard'
import { getFormBlockedReason } from '../utils/formEventEdit'

// 이벤트 ID 가 바뀌면 이름 편집 상태를 모두 새로 시작한다.
export default function FormDetailPage() {
  const { id } = useParams()
  return <FormEventEditor key={id} eventId={id} />
}

function FormEventEditor({ eventId }) {
  const navigate = useNavigate()

  const [event, setEvent] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // 이름 인라인 편집 상태. editedTitle 이 null 이면 서버의 현재 이벤트 이름을 따른다.
  const [editedTitle, setEditedTitle] = useState(null)
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleInput, setTitleInput] = useState('')
  const placeholderEdit = usePlaceholderEdit()

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const isSubmittingRef = useRef(false)

  useEffect(() => {
    let ignore = false

    fetchAdminEventDetail(eventId)
      .then((nextEvent) => {
        if (!ignore) setEvent(nextEvent)
      })
      .catch((err) => {
        if (!ignore) setLoadError(err?.message || '페이지 정보를 불러오지 못했습니다.')
      })

    return () => {
      ignore = true
    }
  }, [eventId])

  // 파일 교체가 없는 화면이라 FILE 화면의 편집 상태 계산에서 이름과 입력 예시 부분만 쓴다.
  const {
    effectiveTitle,
    isTitleChanged,
    isPlaceholdersChanged,
    placeholderDraft,
    effectivePlaceholders,
    hasChanges,
    canSubmit,
    submitHint,
  } = getEditState({
    event,
    editedTitle,
    isEditingTitle,
    titleInput,
    editedPlaceholders: placeholderEdit.edited,
    placeholderInputs: placeholderEdit.inputs,
    isSubmitting,
    isRefreshing,
  })

  const displayedTitle = editedTitle ?? event?.eventTitle ?? ''
  const blockedReason = event ? getFormBlockedReason(event) : null
  const settingTexts = event ? getSettingTexts(event) : null
  const safeFormHref = event ? toSafeHttpUrl(event.formUrl) : null

  // 저장하지 않은 이름이나 입력 예시가 있으면 다른 화면으로의 이동과 새로고침·탭 닫기를 막는다.
  // 저장 성공 직후 대시보드로 이동할 때는 allowLeaveRef 로 풀어 이탈 확인창을 띄우지 않는다.
  // 종료·오류 안내로 바뀐 뒤에는 저장할 수도, 확인창을 띄울 수도 없으므로 막지 않는다.
  const { blocker, allowLeaveRef } = useLeaveGuard(hasChanges && !blockedReason && !loadError)

  // 최신 정보를 기다리는 동안에도 이름과 예시를 바꿀 수 있어, 응답이 온 시점의 초안을 읽는다.
  const draftRef = useRef(null)
  useEffect(() => {
    draftRef.current = { editedTitle, isEditingTitle, titleInput, placeholderDraft }
  })

  const handleRetryLoad = async () => {
    setLoadError(null)
    try {
      setEvent(await fetchAdminEventDetail(eventId))
    } catch (err) {
      setLoadError(err?.message || '페이지 정보를 불러오지 못했습니다.')
    }
  }

  // 수정 중인 이름과 예시는 그대로 두고 서버의 현재 설정 요약만 갱신한다.
  const handleRefresh = async () => {
    if (isRefreshing) return

    setIsRefreshing(true)
    try {
      const nextEvent = await fetchAdminEventDetail(eventId)
      const draft = { event, nextEvent, ...draftRef.current }
      const isTitleSaved = isTitleAlreadySaved(draft)
      const isPlaceholdersSaved = isPlaceholdersAlreadySaved(draft)
      syncCachedEvent(nextEvent)
      setEvent(nextEvent)
      setEditedTitle((current) =>
        isTitleSaved || current === nextEvent.eventTitle ? null : current,
      )
      if (isTitleSaved) setIsEditingTitle(false)
      if (isPlaceholdersSaved) placeholderEdit.reset()
      setSubmitError(null)
      toast.success(getRefreshToastMessage({ isTitleSaved, isPlaceholdersSaved }))
    } catch (err) {
      toast.error(err?.message || '최신 정보를 불러오지 못했습니다.', { duration: 2000 })
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleStartEditTitle = () => {
    if (isSubmitting || !event) return
    setTitleInput(displayedTitle)
    setIsEditingTitle(true)
  }

  const handleConfirmEditTitle = () => {
    const trimmed = titleInput.trim()
    if (!trimmed || !event) return
    setEditedTitle(trimmed === event.eventTitle ? null : trimmed)
    setIsEditingTitle(false)
    setSubmitError((current) => (current?.needsRefresh ? current : null))
  }

  const handleCancelEditTitle = () => {
    setIsEditingTitle(false)
    setTitleInput(displayedTitle)
  }

  const handleConfirmPlaceholders = () => {
    placeholderEdit.confirm()
    setSubmitError((current) => (current?.needsRefresh ? current : null))
  }

  const copyText = (text, successMessage) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast.success(successMessage)
      })
      .catch((err) => {
        toast.error('복사 실패', { duration: 2000 })
        console.error('복사 실패:', err)
      })
  }

  const handleSubmit = async () => {
    if (!canSubmit || isSubmittingRef.current) return

    // 이름이나 예시를 고치다가 확인 버튼을 누르지 않고 바로 저장을 눌렀을 때도 현재 입력값을 반영한다.
    const targetTitle = effectiveTitle
    setEditedTitle(isTitleChanged ? targetTitle : null)
    setIsEditingTitle(false)
    placeholderEdit.confirm()

    isSubmittingRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      await runWork(
        getWorkOverlayCopy({
          isTitleChanged,
          isPlaceholdersChanged,
          eventTitle: event.eventTitle,
          targetTitle,
        }),
        () =>
          saveTitleAndPlaceholders({
            eventId: event.id,
            isTitleChanged,
            targetTitle,
            updateTitle: updateEventTitle,
            isPlaceholdersChanged,
            searchPlaceholders: toSearchPlaceholders(event.searchColumns, effectivePlaceholders),
            updatePlaceholders: updateSearchPlaceholders,
          }),
      )

      allowLeaveRef.current = true
      toast.success(getSuccessToastMessage({ isTitleChanged, isPlaceholdersChanged }))
      navigate('/dashboard')
    } catch (err) {
      // 이름은 저장됐으므로 다시 저장하면 입력 예시만 보낸다.
      if (err?.titleAlreadySaved) {
        setEvent((current) => ({ ...current, eventTitle: targetTitle }))
        setEditedTitle(null)
      }
      setSubmitError(toSubmitError(err))
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const goDashboard = () => navigate('/dashboard')

  const renderStatus = ({ title, message }) => (
    <div className='csvDetail-status' role='alert'>
      <div className='csvDetail-status__title'>{title}</div>
      {message && <div className='csvDetail-status__message'>{message}</div>}
      <div className='csvDetail-status__actions'>
        <button type='button' className='csvDetail-secondaryButton' onClick={goDashboard}>
          대시보드로 돌아가기
        </button>
        <EventButton text='다시 시도' onClick={handleRetryLoad} />
      </div>
    </div>
  )

  let content
  if (loadError) {
    content = renderStatus({ title: '페이지 정보를 불러오지 못했습니다', message: loadError })
  } else if (!event) {
    // 수정할 수 없는 이벤트일 수도 있어 편집 영역은 정보를 받은 뒤에 보여 준다.
    content = <CurrentSettingsSkeleton eventType='FORM' />
  } else if (blockedReason) {
    content = renderStatus({ title: '수정할 수 없는 페이지입니다', message: blockedReason })
  } else {
    content = (
      <>
        {/* ================= Current Settings ================= */}
        <div className='csvDetail-summary'>
          <div className='csvDetail-summary__title'>현재 설정</div>
          <dl className='csvDetail-summary__list'>
            <EventTitleRow
              title={displayedTitle}
              isEditing={isEditingTitle}
              input={titleInput}
              onInputChange={setTitleInput}
              onStart={handleStartEditTitle}
              onConfirm={handleConfirmEditTitle}
              onCancel={handleCancelEditTitle}
              disabled={isSubmitting}
            />
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>페이지 ID</dt>
              <dd className='csvDetail-summary__value csvDetail-summary__value--id'>
                <span>{event.id}</span>
                <button
                  type='button'
                  className='csvDetail-summary__copy'
                  onClick={() => copyText(event.id, 'ID가 복사되었습니다!')}
                  aria-label='페이지 ID 복사'
                >
                  <Icon name='detail-copy' height={14} />
                </button>
              </dd>
            </div>
            {settingTexts.createdDate && (
              <div className='csvDetail-summary__row'>
                <dt className='csvDetail-summary__label'>생성일</dt>
                <dd className='csvDetail-summary__value'>{settingTexts.createdDate}</dd>
              </div>
            )}
            {settingTexts.count && (
              <div className='csvDetail-summary__row'>
                <dt className='csvDetail-summary__label'>현재 응답</dt>
                <dd className='csvDetail-summary__value'>{settingTexts.count}</dd>
              </div>
            )}
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>조회 수</dt>
              <dd className='csvDetail-summary__value'>{settingTexts.viewCount}</dd>
            </div>
            {settingTexts.expiration && (
              <div className='csvDetail-summary__row'>
                <dt className='csvDetail-summary__label'>자동 종료 예정</dt>
                <dd
                  className={`csvDetail-summary__value${settingTexts.expiration.isSoon ? ' csvDetail-summary__value--soon' : ''}`}
                >
                  {settingTexts.expiration.date}
                </dd>
              </div>
            )}
            <SearchColumnsRow
              columns={event.searchColumns}
              placeholders={effectivePlaceholders}
              edit={placeholderEdit}
              onConfirm={handleConfirmPlaceholders}
              disabled={isSubmitting}
            />
            {safeFormHref && (
              <div className='csvDetail-summary__row'>
                <dt className='csvDetail-summary__label'>연결된 폼</dt>
                <dd className='csvDetail-summary__value formDetail-form'>
                  {/* 데스크톱은 주소를, 모바일은 긴 주소 대신 'Google Form 열기'를 보여준다. 링크는 하나이고 글자만 CSS 로 바꾼다. */}
                  <a
                    href={safeFormHref}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='formDetail-form__link'
                    aria-label='연결된 Google Form 열기 (새 탭)'
                    title={event.formUrl}
                  >
                    <span className='formDetail-form__url'>{event.formUrl}</span>
                    <span className='formDetail-form__label'>Google Form 열기</span>
                    <Icon name='button-external' width={13} height={13} aria-hidden='true' />
                  </a>
                  <button
                    type='button'
                    className='csvDetail-summary__copy formDetail-form__copy'
                    onClick={() => copyText(event.formUrl, '링크가 복사되었습니다!')}
                    aria-label='폼 링크 복사'
                  >
                    <Icon name='detail-copy' height={14} />
                  </button>
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* ================= Submit ================= */}
        <div className='csvDetail-submit'>
          {submitError && (
            <div className='csvDetail-alert' role='alert'>
              <div className='csvDetail-alert__message'>{submitError.message}</div>
              {submitError.needsRefresh && (
                <button
                  type='button'
                  className='csvDetail-alert__refresh'
                  onClick={handleRefresh}
                  disabled={isRefreshing || isSubmitting}
                >
                  {isRefreshing ? '불러오는 중...' : '최신 정보 불러오기'}
                </button>
              )}
            </div>
          )}

          <div className='csvDetail-actions'>
            {submitHint && <div className='csvDetail-actions__hint'>{submitHint}</div>}
            <div className='csvDetail-actions__buttons'>
              <button
                type='button'
                className='csvDetail-secondaryButton'
                onClick={goDashboard}
                disabled={isSubmitting}
              >
                취소
              </button>
              <EventButton variant='navy' text='저장' onClick={handleSubmit} disabled={!canSubmit} />
            </div>
          </div>
        </div>

        <ConfirmModal
          isOpen={blocker.state === 'blocked'}
          title='저장하지 않고 나갈까요?'
          description='수정 중인 내용이 저장되지 않고 사라집니다.'
          cancelText='계속 수정'
          confirmText='나가기'
          variant='danger'
          onConfirm={() => blocker.proceed?.()}
          onClose={() => blocker.reset?.()}
        />
      </>
    )
  }

  return (
    <div className='csvDetail'>
      <div className='csvDetail-container'>
        {/* ================= Header ================= */}
        <div className='csvDetail-header'>
          <div className='csvDetail-title'>조회 페이지 상세정보 - FORM</div>
        </div>

        {content}
      </div>
    </div>
  )
}
