import './CsvDetailPage.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import EventButton from '../../../components/eventButton/EventButton'
import CsvFileUpload from '../../../components/csvFileUpload/CsvFileUpload'
import CsvColumnSelect from '../../../components/csvColumnSelect/CsvColumnSelect'
import CsvPreview from '../../../components/csvPreview/CsvPreview'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import FileDropOverlay from '../../../components/fileDropOverlay/FileDropOverlay'
import { runWork } from '../../../components/workOverlay/workOverlayStore'
import { Icon } from '../../../components/icon/Icon'
import CurrentSettingsSkeleton from '../component/CurrentSettingsSkeleton'
import { fetchFileEventDetail } from '../apis/fetchFileEventDetail'
import { replaceFileDataset } from '../apis/replaceFileDataset'
import { updateEventTitle } from '../apis/updateEventTitle'
import {
  EMPTY_SEARCH_VALUE,
  getBlockedReason,
  getEditState,
  getSuccessToastMessage,
  getWorkOverlayCopy,
  saveFileEventEdits,
  toSearchValue,
  toSubmitError,
} from '../utils/fileEventEdit'
import { parseCsvDataset } from '../../../utils/csvDatasetParser'
import { findDuplicateLookupKeys } from '../../../utils/csvDuplicateKeys'
import {
  convertExcelFile,
  isExcelFileName,
  isUploadFileName,
  sheetNotice,
  UPLOAD_TYPE_ERROR,
} from '../../../utils/excelFile'
import { keepAvailableColumns } from '../../../utils/csvColumnSelection'
import { getExpiration } from '../../../utils/eventExpiration'
import { UNKNOWN_FILE_NAME } from '../../../utils/fileNameLabel'
import { useLeaveGuard } from '../../../utils/useLeaveGuard'
import { useWindowFileDrop } from '../../../utils/useWindowFileDrop'

const NO_DUPLICATE_KEY_GROUPS = []

// 이벤트 ID 가 바뀌면 이름·파일·선택 상태를 모두 새로 시작한다.
export default function CsvDetailPage() {
  const { id } = useParams()
  return <CsvEventEditor key={id} eventId={id} />
}

function CsvEventEditor({ eventId }) {
  const navigate = useNavigate()

  const [event, setEvent] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // 이름 인라인 편집 상태. editedTitle 이 null 이면 서버의 현재 이벤트 이름을 따른다.
  const [editedTitle, setEditedTitle] = useState(null)
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleInput, setTitleInput] = useState('')
  const titleInputRef = useRef(null)
  const editTitleButtonRef = useRef(null)

  // 저장 후보. 검증을 통과한 파일만 담는다.
  const [dataset, setDataset] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [isReading, setIsReading] = useState(false)
  // 연속으로 파일을 고르면 마지막 파일의 읽기 결과만 반영한다.
  const readRequestRef = useRef(0)

  // 첫 파일을 읽기 전에는 null 이다. 이후에는 사용자가 고른 값이 다음 파일의 기준이 된다.
  const [selection, setSelection] = useState(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const isSubmittingRef = useRef(false)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)

  useEffect(() => {
    let ignore = false

    fetchFileEventDetail(eventId)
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

  useEffect(() => {
    if (isEditingTitle) {
      titleInputRef.current?.focus()
    }
  }, [isEditingTitle])

  const searchValue = selection?.searchValue ?? EMPTY_SEARCH_VALUE
  const displayValue = selection?.displayValue ?? []
  const editState = getEditState({
    event,
    editedTitle,
    isEditingTitle,
    titleInput,
    dataset,
    searchValue,
    isReading,
    isSubmitting,
    isRefreshing,
  })
  const {
    effectiveTitle,
    isTitleChanged,
    isFileChanged,
    validSearch,
    hasChanges,
    canSubmit,
    requiresConfirm,
    submitHint,
  } = editState

  const displayedTitle = editedTitle ?? event?.eventTitle ?? ''
  const blockedReason = event ? getBlockedReason(event) : null
  // 자동 종료 예정일. 예정일이 없는 예전 페이지는 null 이라 행을 보여주지 않는다.
  const expiration = event ? getExpiration(event.activeUntil) : null

  // 명단 전체를 훑으므로 새 파일이나 조회 항목이 바뀔 때만 다시 계산한다(이름 입력 때는 다시 하지 않는다).
  const duplicateKeyGroups = useMemo(
    () =>
      dataset
        ? findDuplicateLookupKeys({
            headers: dataset.headers,
            rows: dataset.rows,
            searchColumns: searchValue.filter((value) => value !== '선택'),
          })
        : NO_DUPLICATE_KEY_GROUPS,
    [dataset, searchValue],
  )

  // 저장하지 않은 변경 사항이 있으면 다른 화면으로의 이동과 새로고침·탭 닫기를 막는다.
  // 저장 성공 직후 대시보드로 이동할 때는 allowLeaveRef 로 풀어 이탈 확인창을 띄우지 않는다.
  const { blocker, allowLeaveRef } = useLeaveGuard(hasChanges)

  const handleRetryLoad = async () => {
    setLoadError(null)
    try {
      setEvent(await fetchFileEventDetail(eventId))
    } catch (err) {
      setLoadError(err?.message || '페이지 정보를 불러오지 못했습니다.')
    }
  }

  // 업로드한 파일과 수정 중인 이름은 그대로 두고 서버의 현재 설정 요약만 갱신한다.
  const handleRefresh = async () => {
    if (isRefreshing) return

    setIsRefreshing(true)
    try {
      const nextEvent = await fetchFileEventDetail(eventId)
      setEvent(nextEvent)
      setEditedTitle((current) => (current === nextEvent.eventTitle ? null : current))
      setSubmitError(null)
      toast.success('최신 정보를 불러왔습니다. 현재 설정을 확인한 뒤 다시 저장해 주세요.')
    } catch (err) {
      toast.error(err?.message || '최신 정보를 불러오지 못했습니다.', { duration: 2000 })
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleStartEditTitle = () => {
    if (isSubmitting || !event) return
    setTitleInput(editedTitle ?? event.eventTitle ?? '')
    setIsEditingTitle(true)
  }

  const handleConfirmEditTitle = () => {
    const trimmed = titleInput.trim()
    if (!trimmed || !event) return
    setEditedTitle(trimmed === event.eventTitle ? null : trimmed)
    setIsEditingTitle(false)
    setSubmitError((current) => (current?.needsRefresh ? current : null))
    requestAnimationFrame(() => editTitleButtonRef.current?.focus())
  }

  const handleCancelEditTitle = () => {
    setIsEditingTitle(false)
    setTitleInput(editedTitle ?? event?.eventTitle ?? '')
    requestAnimationFrame(() => editTitleButtonRef.current?.focus())
  }

  const handleTitleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      handleConfirmEditTitle()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      handleCancelEditTitle()
    }
  }

  const handleFileSelect = async (file) => {
    const requestId = readRequestRef.current + 1
    readRequestRef.current = requestId

    // 이전 파일이 실수로 전송되지 않게 읽기 전에 저장 후보를 비운다.
    setDataset(null)
    setFileError(null)
    setIsReading(true)
    // 이전 파일에 대한 서버 오류는 지우고, 최신 정보 확인이 필요한 오류는 남긴다.
    setSubmitError((current) => (current?.needsRefresh ? current : null))

    try {
      // 파일 선택 창에서 '모든 파일'을 골라 엑셀이 아닌 파일을 올릴 수 있으므로 여기서도 막는다.
      if (!isUploadFileName(file.name)) throw new Error(UPLOAD_TYPE_ERROR)

      // 엑셀은 첫 번째 시트를 CSV 로 바꿔 검증하고, 서버에도 바꾼 CSV 를 보낸다. 이름은 원래 파일 이름을 둔다.
      let dataFile = file
      let fileNote = null
      if (isExcelFileName(file.name)) {
        const converted = await convertExcelFile(file)
        dataFile = converted.file
        fileNote = sheetNotice(converted)
      }

      let buffer
      try {
        buffer = await dataFile.arrayBuffer()
      } catch {
        throw new Error('파일을 읽을 수 없습니다.')
      }
      const parsed = parseCsvDataset(buffer, file.name)
      if (readRequestRef.current !== requestId) return

      setDataset({ ...parsed, file: dataFile, fileName: file.name, fileNote })
      setSelection((current) => {
        const base = current
          ? {
              searchColumns: current.searchValue.filter((value) => value !== '선택'),
              displayColumns: current.displayValue,
            }
          : { searchColumns: event.searchColumns, displayColumns: event.displayColumns }
        const next = keepAvailableColumns(base, parsed.headers)
        return { searchValue: toSearchValue(next.searchColumns), displayValue: next.displayColumns }
      })
    } catch (err) {
      if (readRequestRef.current !== requestId) return
      setFileError(`${file.name}: ${err.message}`)
    } finally {
      if (readRequestRef.current === requestId) setIsReading(false)
    }
  }

  // 화면 전체 드래그 업로드. 수정할 수 없는 상태이거나 읽기·저장 중, 확인 모달이 떠 있으면 받지 않는다.
  const isDragging = useWindowFileDrop({
    disabled:
      !event ||
      Boolean(loadError) ||
      Boolean(blockedReason) ||
      isReading ||
      isSubmitting ||
      isConfirmOpen ||
      blocker.state === 'blocked',
    onFile: handleFileSelect,
  })

  const handleClearFile = () => {
    if (isSubmitting) return
    readRequestRef.current += 1
    setDataset(null)
    setFileError(null)
    setIsReading(false)
    setSelection(null)
    setSubmitError((current) => (current?.needsRefresh ? current : null))
  }

  const handleSearchChange = (nextValue) => {
    setSelection((current) => ({ displayValue: [], ...current, searchValue: nextValue }))
  }

  const handleDisplayChange = (nextValue) => {
    setSelection((current) => ({ searchValue: EMPTY_SEARCH_VALUE, ...current, displayValue: nextValue }))
  }

  const handleCopyId = () => {
    navigator.clipboard
      .writeText(event.id)
      .then(() => {
        toast.success('ID가 복사되었습니다!')
      })
      .catch((err) => {
        toast.error('복사 실패', { duration: 2000 })
        console.error('복사 실패:', err)
      })
  }

  const submitChanges = async ({
    targetTitle = effectiveTitle,
    titleChanged = isTitleChanged,
    fileChanged = isFileChanged,
  } = {}) => {
    if (isSubmittingRef.current) return
    if (!canSubmit) {
      setIsConfirmOpen(false)
      return
    }

    isSubmittingRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    setIsConfirmOpen(false)

    try {
      await runWork(
        getWorkOverlayCopy({
          isTitleChanged: titleChanged,
          isFileChanged: fileChanged,
          eventTitle: event.eventTitle,
          targetTitle,
        }),
        () =>
          saveFileEventEdits({
            eventId: event.id,
            isFileChanged: fileChanged,
            isTitleChanged: titleChanged,
            targetTitle,
            dataset,
            validSearch,
            displayValue,
            replaceFile: replaceFileDataset,
            updateTitle: updateEventTitle,
          }),
      )

      allowLeaveRef.current = true
      toast.success(
        getSuccessToastMessage({ isTitleChanged: titleChanged, isFileChanged: fileChanged }),
      )
      navigate('/dashboard')
    } catch (err) {
      if (err?.fileAlreadyReplaced) {
        // 파일 교체는 이미 반영되었으므로 첨부 파일을 비우고 현재 설정을 최신화해 이름만 다시 저장할 수 있게 한다.
        setDataset(null)
        setSelection(null)
        let refreshed = false
        try {
          setEvent(await fetchFileEventDetail(event.id))
          refreshed = true
        } catch {
          refreshed = false
        }
        const errorState = toSubmitError(err, {
          isFileChanged: fileChanged,
          fileAlreadyReplaced: true,
        })
        setSubmitError({ ...errorState, needsRefresh: !refreshed })
      } else {
        setSubmitError(toSubmitError(err, { isFileChanged: fileChanged }))
      }
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const handleSubmitClick = () => {
    if (!canSubmit) return

    // 인라인 이름 입력 중에 확인 버튼을 누르지 않고 바로 저장을 눌렀을 때도 현재 입력값을 반영한다.
    if (isEditingTitle) {
      setEditedTitle(effectiveTitle === event.eventTitle ? null : effectiveTitle)
      setIsEditingTitle(false)
    }

    if (requiresConfirm) {
      setIsConfirmOpen(true)
      return
    }

    submitChanges({
      targetTitle: effectiveTitle,
      titleChanged: isTitleChanged,
      fileChanged: isFileChanged,
    })
  }

  const handleConfirmClose = () => setIsConfirmOpen(false)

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
    content = <CurrentSettingsSkeleton />
  } else if (blockedReason) {
    content = renderStatus({ title: '수정할 수 없는 페이지입니다', message: blockedReason })
  } else {
    content = (
      <>
        {/* ================= Current Settings ================= */}
        <div className='csvDetail-summary'>
          <div className='csvDetail-summary__title'>현재 설정</div>
          <dl className='csvDetail-summary__list'>
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>페이지 이름</dt>
              {isEditingTitle ? (
                <dd className='csvDetail-summary__value csvDetail-summary__value--editing'>
                  <input
                    ref={titleInputRef}
                    type='text'
                    className='csvDetail-summary__titleInput'
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    onKeyDown={handleTitleKeyDown}
                    placeholder='페이지 이름을 입력하세요.'
                    aria-label='페이지 이름'
                    disabled={isSubmitting}
                  />
                  <div className='csvDetail-summary__titleActions'>
                    <button
                      type='button'
                      className='csvDetail-summary__titleConfirm'
                      onClick={handleConfirmEditTitle}
                      disabled={isSubmitting || titleInput.trim().length === 0}
                    >
                      확인
                    </button>
                    <button
                      type='button'
                      className='csvDetail-summary__titleCancel'
                      onClick={handleCancelEditTitle}
                      disabled={isSubmitting}
                    >
                      취소
                    </button>
                  </div>
                </dd>
              ) : (
                <dd className='csvDetail-summary__value csvDetail-summary__value--title'>
                  <span className='csvDetail-summary__titleText'>{displayedTitle}</span>
                  <button
                    ref={editTitleButtonRef}
                    type='button'
                    className='csvDetail-summary__editBtn'
                    onClick={handleStartEditTitle}
                    disabled={isSubmitting}
                    aria-label='페이지 이름 편집'
                    title='이름 편집'
                  >
                    <Icon name='detail-input' height={13} />
                  </button>
                </dd>
              )}
            </div>
            {/* 새 파일을 골라도 저장 전까지는 서버에 저장된 파일명을 보여준다. */}
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>현재 파일</dt>
              <dd className='csvDetail-summary__value'>
                {event.fileName ?? <span className='csvDetail-summary__none'>{UNKNOWN_FILE_NAME}</span>}
              </dd>
            </div>
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>페이지 ID</dt>
              <dd className='csvDetail-summary__value csvDetail-summary__value--id'>
                <span>{event.id}</span>
                <button
                  type='button'
                  className='csvDetail-summary__copy'
                  onClick={handleCopyId}
                  aria-label='페이지 ID 복사'
                >
                  <Icon name='detail-copy' height={14} />
                </button>
              </dd>
            </div>
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>현재 명단</dt>
              <dd className='csvDetail-summary__value'>{`${event.count ?? 0}개 행`}</dd>
            </div>
            {expiration && (
              <div className='csvDetail-summary__row'>
                <dt className='csvDetail-summary__label'>자동 종료 예정</dt>
                <dd
                  className={`csvDetail-summary__value${expiration.isSoon ? ' csvDetail-summary__value--soon' : ''}`}
                >
                  {expiration.date}
                </dd>
              </div>
            )}
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>조회에 사용할 정보</dt>
              <dd className='csvDetail-summary__value csvDetail-summary__chips'>
                {event.searchColumns.map((column) => (
                  <span key={column} className='csvDetail-summary__chip'>
                    {column}
                  </span>
                ))}
              </dd>
            </div>
            <div className='csvDetail-summary__row'>
              <dt className='csvDetail-summary__label'>조회 결과에 표시할 정보</dt>
              <dd className='csvDetail-summary__value csvDetail-summary__chips'>
                {event.displayColumns.length > 0 ? (
                  event.displayColumns.map((column) => (
                    <span
                      key={column}
                      className='csvDetail-summary__chip csvDetail-summary__chip--display'
                    >
                      {column}
                    </span>
                  ))
                ) : (
                  <span className='csvDetail-summary__none'>없음</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* ================= File Upload ================= */}
        <CsvFileUpload
          inputId='csvDetailFileInput'
          fileName={dataset?.fileName ?? ''}
          isReading={isReading}
          error={fileError}
          disabled={isSubmitting}
          optional
          allowDrop
          emptyTitle='눌러서 새 파일을 선택하세요'
          dropTitle='새 파일을 끌어다 놓거나 눌러서 선택하세요'
          fileNote={dataset?.fileNote ?? null}
          onFileSelect={handleFileSelect}
          onClear={handleClearFile}
        />

        {/* 새 파일을 첨부했을 때만 컬럼 선택과 미리보기를 표시한다. */}
        {dataset && (
          <>
            {/* ================= Form Fields ================= */}
            <CsvColumnSelect
              columns={dataset.headers}
              searchValue={searchValue}
              onSearchChange={handleSearchChange}
              displayValue={displayValue}
              onDisplayChange={handleDisplayChange}
              disabled={isSubmitting}
              duplicateKeyGroups={duplicateKeyGroups}
            />

            {/* ================= CSV Preview ================= */}
            <CsvPreview
              fileName={dataset.fileName}
              rowCount={dataset.rowCount}
              columns={dataset.headers}
              previewRows={dataset.previewRows}
              showDescription={false}
            />
          </>
        )}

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
              <EventButton
                variant='navy'
                text='저장'
                onClick={handleSubmitClick}
                disabled={!canSubmit}
              />
            </div>
          </div>
        </div>

        <ConfirmModal
          isOpen={isConfirmOpen}
          title={isTitleChanged ? '변경 사항을 저장할까요?' : '파일을 변경할까요?'}
          description={
            isTitleChanged ? (
              <>
                페이지 이름 변경과 함께 ‘<strong>{dataset?.fileName}</strong>’으로 기존 명단 전체가
                교체됩니다. 페이지 ID와 조회 링크는 유지됩니다.
              </>
            ) : (
              <>
                ‘<strong>{dataset?.fileName}</strong>’으로 기존 명단 전체가 교체됩니다. 페이지 ID와
                조회 링크는 유지됩니다.
              </>
            )
          }
          confirmText={isTitleChanged ? '저장' : '변경'}
          onConfirm={() => submitChanges()}
          onClose={handleConfirmClose}
        />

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
      {isDragging && <FileDropOverlay />}
      <div className='csvDetail-container'>
        {/* ================= Header ================= */}
        <div className='csvDetail-header'>
          <div className='csvDetail-title'>조회 페이지 수정 - FILE</div>
        </div>

        {content}
      </div>
    </div>
  )
}
