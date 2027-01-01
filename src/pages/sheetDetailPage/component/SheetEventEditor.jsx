import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import ChevronIcon from '../../../assets/create/create-chevron.svg?react'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import EventButton from '../../../components/eventButton/EventButton'
import SheetSyncNotice from '../../../components/sheetSync/SheetSyncNotice'
import SheetSyncRow from '../../../components/sheetSync/SheetSyncRow'
import { useSheetSync } from '../../../components/sheetSync/useSheetSync'
import { runWork } from '../../../components/workOverlay/workOverlayStore'
import { invalidateEventListCache, syncCachedEvent } from '../../../utils/eventListCache'
import { requestGoogleConsent, useGoogleConsentReturn } from '../../../utils/googleConsent'
import { readGoogleConsentDraft } from '../../../utils/googleConsentStorage'
import { omitSearchPlaceholders, toSearchPlaceholders } from '../../../utils/searchPlaceholders'
import { SHEET_DETAIL_COPY, SHEET_SOURCE_COPY } from '../../../utils/sheetCopy'
import { readSheetRows, readSheetTabs } from '../../../utils/sheetRequests'
import { useLeaveGuard } from '../../../utils/useLeaveGuard'
import { fetchSheetEventDetail } from '../../csvDetailPage/apis/fetchAdminEventDetail'
import { updateEventTitle } from '../../csvDetailPage/apis/updateEventTitle'
import { updateSearchPlaceholders } from '../../csvDetailPage/apis/updateSearchPlaceholders'
import EventTitleRow from '../../csvDetailPage/component/EventTitleRow'
import SearchColumnsRow from '../../csvDetailPage/component/SearchColumnsRow'
import {
  getRefreshToastMessage,
  getSuccessToastMessage,
  isPlaceholdersAlreadySaved,
  isTitleAlreadySaved,
  saveTitleAndPlaceholders,
} from '../../csvDetailPage/utils/fileEventEdit'
import { usePlaceholderEdit } from '../../csvDetailPage/utils/usePlaceholderEdit'
import { shouldBlockFormCreateLeave } from '../../formCreatePage/utils/formCreateLeave'
import {
  applySavedSheet,
  applySyncedSheet,
  getConfirmCopy,
  getSheetEditState,
  getSheetWorkCopy,
  isSelectionSaved,
  keepNewerEvent,
  keepSelection,
  openSheetSource,
  readConnectedSheet,
  shouldDismissSaveResult,
  toColumnSelection,
  toSavedPlaceholders,
  toSheetSubmitError,
} from '../utils/sheetEventEdit'
import SheetRelinkFields from './SheetRelinkFields'
import SheetSettings from './SheetSettings'

const REFRESH_ERROR_MESSAGE = '최신 정보를 불러오지 못했습니다.'

// Google 권한 화면에 다녀왔으면 떠나기 전에 고치던 이름과 입력 예시를 되살린다. 시트와 항목은 다시 고른다.
const getSavedTitle = (path, eventTitle) => {
  const savedTitle = readGoogleConsentDraft(path)?.eventTitle
  return typeof savedTitle === 'string' && savedTitle !== eventTitle ? savedTitle : null
}
const getSavedPlaceholders = (path) =>
  toSavedPlaceholders(readGoogleConsentDraft(path)?.searchPlaceholders)

/**
 * 시트로 만든 페이지의 이름, 시트, 조회 항목, 입력 예시를 고치고 시트 내용을 반영한다.
 * @param event 상세 조회의 페이지
 * @param {(update: (prev) => object) => void} onEventChange 저장하거나 반영해 바뀐 값을 옮긴다. 바뀌지 않는 함수여야 한다
 */
export default function SheetEventEditor({ event, onEventChange }) {
  const navigate = useNavigate()
  const path = `/editsheet/${event.id}`
  const { isSyncing, canSave, sheet, isIssuesUnknown, isConflict, buttonId, relink, dismiss } =
    useSheetSync(event, {
      // 다시 저장할 수 있게 되기 전에 그려 두어야, 그사이 다른 곳에서 고친 예시를 옛 값으로 되돌리지 않는다.
      onEventRead: (readEvent) =>
        flushSync(() => onEventChange((prev) => keepNewerEvent(prev, readEvent))),
    })

  // 이름을 고치는 상태는 파일 상세정보와 같다. editedTitle 이 null 이면 서버의 이름을 따른다.
  const [editedTitle, setEditedTitle] = useState(() => getSavedTitle(path, event.eventTitle))
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleInput, setTitleInput] = useState('')
  const placeholderEdit = usePlaceholderEdit(() => getSavedPlaceholders(path))

  // 다시 고르는 시트와 탭, 명단(SheetSourcePicker 의 value). 다시 고르는 중이 아니면 null 이다.
  const [picked, setPicked] = useState(null)
  const [pickedColumns, setPickedColumns] = useState(() => toColumnSelection(event))
  // 이번에 다시 고른 것을 저장해 보았는지. 저장의 결과는 저장 버튼 위에서 알린다.
  const [isSaveTried, setIsSaveTried] = useState(false)
  // 지금 안내가 그 저장의 결과인지. 시각이 바뀐 것만 보았으면 다른 기기의 반영일 수 있어 아니다.
  // 고른 대로 저장됐는지는 상세를 다시 읽어 견주고, 맞으면 다시 고르기를 닫는다.
  const isSaveResult = isSaveTried && !isIssuesUnknown

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const relinkButtonRef = useRef(null)
  const cancelButtonRef = useRef(null)

  const dataset = picked?.dataset ?? null
  const selection = useMemo(() => keepSelection(pickedColumns, dataset), [pickedColumns, dataset])
  const updateSelection = (patch) =>
    setPickedColumns((prev) => ({ ...keepSelection(prev, dataset), ...patch }))

  const {
    effectiveTitle,
    isTitleChanged,
    isChanged: isSheetChanged,
    requiresConfirm,
    payload,
    validSearch,
    isPlaceholdersChanged,
    placeholderDraft,
    effectivePlaceholders,
    hasChanges,
    canSubmit,
    submitHint,
  } = getSheetEditState({
    event,
    picked,
    selection,
    canSave,
    isSyncing,
    editedTitle,
    isEditingTitle,
    titleInput,
    editedPlaceholders: placeholderEdit.edited,
    placeholderInputs: placeholderEdit.inputs,
    isSubmitting,
    isRefreshing,
  })

  // 답을 기다리는 사이에도 이름과 시트, 예시를 바꿀 수 있어 답이 온 때의 값을 읽는다. 화면을 떠났으면 null 이다.
  const draftRef = useRef(null)
  useEffect(() => {
    draftRef.current = {
      editedTitle,
      isEditingTitle,
      titleInput,
      placeholderDraft,
      picked,
      columns: {
        searchColumns: validSearch,
        displayColumns: selection.displayValue,
        placeholders: selection.placeholders,
      },
      isSheetChanged,
      isSaveTried,
    }
    return () => {
      draftRef.current = null
    }
  })

  // Google 권한 화면에서 돌아와 주소의 쿼리만 지우는 이동은 막지 않는다.
  const { blocker, allowLeaveRef } = useLeaveGuard(hasChanges, shouldBlockFormCreateLeave)
  useGoogleConsentReturn(path)

  const resetPlaceholders = useEffectEvent(placeholderEdit.reset)
  // 반영한 결과를 화면이 가진 값으로 옮긴다. 그릴 때만 합치면 다음 반영을 시작할 때 옛 인원과 시각으로 돌아간다.
  useEffect(() => {
    if (!sheet || sheet.sheetSyncedAt <= event.sheetSyncedAt) return
    onEventChange((prev) => applySyncedSheet(prev, sheet))
    if (!isIssuesUnknown) return

    // 답을 받지 못했던 것이 저장이면 바뀐 조회 항목은 이 결과에 없다. 고른 대로 바뀌었으면 다시 고르기를 닫는다.
    fetchSheetEventDetail(event.id)
      .then((nextEvent) => {
        onEventChange((prev) => keepNewerEvent(prev, nextEvent))
        const draft = draftRef.current
        if (!draft?.isSaveTried) return
        // 다시 고르기를 이미 그만두었으면 견줄 것이 없다. 그 뒤에 위 카드에서 고친 예시는 지우지 않는다.
        const { picked: draftPicked, columns } = draft
        if (draftPicked) {
          if (!isSelectionSaved({ nextEvent, picked: draftPicked, selection: columns })) return
          flushSync(() => {
            setPicked(null)
            resetPlaceholders()
          })
        }
        // 저장 버튼 위의 안내가 함께 사라지며 그 안에 있던 포커스를 잃는다.
        if (document.activeElement === document.body) document.getElementById(buttonId)?.focus()
      })
      .catch(() => setSubmitError({ message: REFRESH_ERROR_MESSAGE, needsRefresh: true }))
  }, [sheet, isIssuesUnknown, event.id, event.sheetSyncedAt, onEventChange, buttonId])

  // 이름과 예시, 고르던 것은 그대로 두고 서버의 지금 값만 다시 읽는다. 새 값이 보이면 true 를 돌려준다.
  const handleRefresh = async () => {
    if (isRefreshing) return false

    setIsRefreshing(true)
    try {
      // 앞서 보낸 읽기에는 옛 값이 들어 있을 수 있다.
      fetchSheetEventDetail.expire()
      const nextEvent = await fetchSheetEventDetail(event.id)
      const draft = draftRef.current
      const edits = {
        ...draft,
        event,
        nextEvent,
        // 시트도 바꾸던 중이면 저장할 것이 남아 있다.
        dataset: draft?.isSheetChanged ? draft.picked : null,
      }
      const isTitleSaved = isTitleAlreadySaved(edits)
      const isPlaceholdersSaved = isPlaceholdersAlreadySaved(edits)
      syncCachedEvent(nextEvent)
      invalidateEventListCache()
      onEventChange((prev) => keepNewerEvent(prev, nextEvent))
      setEditedTitle((current) =>
        isTitleSaved || current === nextEvent.eventTitle ? null : current,
      )
      if (isTitleSaved) setIsEditingTitle(false)
      if (isPlaceholdersSaved) {
        // 저장된 항목의 고친 예시를 남겨 두면 뒤에 다른 곳에서 고친 예시를 되돌린다.
        // 고르지 않아 보내지 않은 항목의 것은 다시 고를 때 보이게 남긴다.
        const { searchColumns } = nextEvent
        placeholderEdit.dropSaved(searchColumns)
        setPickedColumns((prev) => ({
          ...prev,
          placeholders: omitSearchPlaceholders(searchColumns, prev.placeholders),
        }))
      }
      setSubmitError(null)
      // 저장할 것이 없으면 바뀐 값이 보이는 것으로 충분하다.
      if (hasChanges) toast.success(getRefreshToastMessage({ isTitleSaved, isPlaceholdersSaved }))
      return true
    } catch (err) {
      toast.error(err?.message || REFRESH_ERROR_MESSAGE, { duration: 2000 })
      return false
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleGrantPermission = () => {
    // 이름과 예시는 적어 두었다가 돌아오면 되살리므로, Google 권한 화면으로 떠날 때 브라우저 확인창을 띄우지 않는다.
    allowLeaveRef.current = true
    requestGoogleConsent(
      {
        ...(isTitleChanged && { eventTitle: effectiveTitle }),
        searchPlaceholders: placeholderDraft,
      },
      path,
    )
  }

  const handleStartEditTitle = () => {
    setTitleInput(editedTitle ?? event.eventTitle ?? '')
    setIsEditingTitle(true)
  }

  const confirmTitle = () => {
    setEditedTitle(isTitleChanged ? effectiveTitle : null)
    setIsEditingTitle(false)
  }

  const readConnected = () => {
    setPicked(openSheetSource(event))
    readConnectedSheet({
      event,
      readTabs: readSheetTabs,
      readRows: readSheetRows,
      getPicked: () => draftRef.current?.picked ?? null,
      setPicked,
    })
  }

  // 누른 버튼이 사라지므로 같은 자리의 반대 버튼으로 포커스를 옮긴다.
  const openRelink = () => {
    flushSync(() => {
      // 이제 예시는 항목을 고르는 칸에서 고친다. 위 카드에서 고치던 예시도 확인한 것으로 보고 이어받는다.
      placeholderEdit.confirm()
      setPickedColumns(toColumnSelection(event, { placeholderDraft }))
      setIsSaveTried(false)
      readConnected()
    })
    cancelButtonRef.current?.focus({ preventScroll: true })
  }

  const dismissSaveResult = () => {
    if (shouldDismissSaveResult({ isRelinking: picked !== null, isSaveResult, isConflict })) {
      dismiss()
    }
  }
  // 취소, 나가기, 뒤로 가기, 머리글의 링크 중 무엇으로 떠나도 같다.
  const handleLeave = useEffectEvent(dismissSaveResult)
  useEffect(() => () => handleLeave(), [])

  const cancelRelink = () => {
    dismissSaveResult()
    flushSync(() => setPicked(null))
    relinkButtonRef.current?.focus({ preventScroll: true })
  }

  // 시트를 먼저 저장하고, 끝난 뒤에 이름을 저장한다(saveFileEventEdits 와 같은 순서). 시트가 저장되지 않으면 이름은 보내지 않는다.
  // 입력 예시는 시트를 저장하면 함께 가고, 시트가 그대로면 이름 다음에 따로 보낸다.
  // 시트를 저장한 결과는 반영과 같은 안내(SheetSyncNotice)가 알린다.
  const submitChanges = async () => {
    setIsConfirmOpen(false)
    if (!canSubmit) return

    setIsSubmitting(true)
    setSubmitError(null)
    const isSheetSaved = payload !== null
    const targetTitle = effectiveTitle
    try {
      const isSaved = await runWork(
        getSheetWorkCopy({
          isSheetSaved,
          isTitleChanged,
          isPlaceholdersChanged,
          eventTitle: event.eventTitle,
          targetTitle,
        }),
        async () => {
          if (isSheetSaved) {
            setIsSaveTried(true)
            const outcome = await relink(payload, picked.tab.title)
            if (!outcome?.sheet) return false
            onEventChange((prev) => applySavedSheet(prev, payload, outcome.sheet))
            setPicked(null)
            placeholderEdit.reset()
          }
          await saveTitleAndPlaceholders({
            eventId: event.id,
            isTitleChanged,
            targetTitle,
            updateTitle: updateEventTitle,
            isPlaceholdersChanged,
            searchPlaceholders: toSearchPlaceholders(event.searchColumns, effectivePlaceholders),
            updatePlaceholders: updateSearchPlaceholders,
          })
          return true
        },
      )

      if (isSaved && (isTitleChanged || isPlaceholdersChanged)) {
        toast.success(
          getSuccessToastMessage({
            isTitleChanged,
            isFileChanged: isSheetSaved,
            isPlaceholdersChanged,
          }),
        )
        if (!isSheetSaved) {
          allowLeaveRef.current = true
          navigate('/dashboard')
          return
        }
        onEventChange((prev) => ({ ...prev, eventTitle: targetTitle }))
        setEditedTitle(null)
      }
    } catch (err) {
      // 이름은 저장됐으므로 다시 저장하면 입력 예시만 보낸다.
      if (err?.titleAlreadySaved) {
        onEventChange((prev) => ({ ...prev, eventTitle: targetTitle }))
        setEditedTitle(null)
      }
      setSubmitError(toSheetSubmitError(err, { isSheetSaved }))
    } finally {
      fetchSheetEventDetail.expire()
      setIsSubmitting(false)
    }
    // 저장에 성공하면 '시트 내용 반영' 버튼, 아니면 저장 버튼 위의 안내다.
    if (isSheetSaved) requestAnimationFrame(() => document.getElementById(buttonId)?.focus())
  }

  const handleSubmitClick = () => {
    if (!canSubmit) return

    // 이름이나 예시를 고치다가 확인을 누르지 않고 바로 저장을 눌렀을 때도 적은 것을 저장한다.
    if (isEditingTitle) confirmTitle()
    if (placeholderEdit.isEditing) placeholderEdit.confirm()
    if (requiresConfirm) setIsConfirmOpen(true)
    else submitChanges()
  }

  const syncNotice = (
    <SheetSyncNotice
      event={event}
      isRelinking={picked !== null}
      onRefresh={handleRefresh}
      onGrantPermission={handleGrantPermission}
    />
  )
  const confirmCopy = isConfirmOpen && picked && getConfirmCopy({ event, picked, isTitleChanged })

  return (
    <>
      <SheetSettings
        event={event}
        searchColumnsRow={
          // 다시 고르는 동안에는 서버에 저장된 예시만 보여 준다.
          <SearchColumnsRow
            columns={event.searchColumns}
            placeholders={picked ? event.searchPlaceholders : effectivePlaceholders}
            edit={placeholderEdit}
            onConfirm={placeholderEdit.confirm}
            canEdit={picked === null}
            disabled={isSubmitting}
          />
        }
      >
        <EventTitleRow
          title={editedTitle ?? event.eventTitle}
          isEditing={isEditingTitle}
          input={titleInput}
          onInputChange={setTitleInput}
          onStart={handleStartEditTitle}
          onConfirm={confirmTitle}
          onCancel={() => setIsEditingTitle(false)}
          disabled={isSubmitting}
        />
      </SheetSettings>

      {picked === null ? (
        <section className='sheetSource'>
          <div className='sheetSource__heading'>
            <div className='sheetSource__title'>{SHEET_SOURCE_COPY.title}</div>
          </div>
          <div className='sheetSource__box'>
            <SheetSyncRow event={event} showsName />
            {syncNotice}
            <div className='sheetDetail-relink'>
              <span className='sheetDetail-relink__guide'>{SHEET_DETAIL_COPY.relinkGuide}</span>
              <button
                type='button'
                ref={relinkButtonRef}
                className='sheetDetail-relink__button'
                onClick={openRelink}
                disabled={isSubmitting}
              >
                {SHEET_DETAIL_COPY.relink}
                <ChevronIcon aria-hidden='true' />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <SheetRelinkFields
          event={event}
          picked={picked}
          onPickedChange={setPicked}
          selection={selection}
          onSelectionChange={updateSelection}
          searchPlaceholders={effectivePlaceholders}
          onReloadConnected={readConnected}
          onGrantPermission={handleGrantPermission}
          onCancel={cancelRelink}
          cancelButtonRef={cancelButtonRef}
          isLeaveConfirmOpen={blocker.state === 'blocked'}
          disabled={isSubmitting}
        />
      )}

      <div className='csvDetail-submit'>
        {/* 저장의 결과나 저장할 수 없는 까닭. 안내의 버튼이 사라질 때 포커스를 받을 자리로도 쓴다. */}
        {picked !== null && (
          <div id={buttonId} className='sheetDetail-saveNotice' tabIndex={-1}>
            {(isSaveResult || !canSave) && syncNotice}
          </div>
        )}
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
              onClick={() => navigate('/dashboard')}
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

      {confirmCopy && (
        <ConfirmModal
          isOpen
          title={confirmCopy.title}
          description={confirmCopy.message.map(({ text, isName }, index) =>
            isName ? <strong key={index}>{text}</strong> : text,
          )}
          summaryItems={confirmCopy.summaryItems}
          cancelText={confirmCopy.cancel}
          confirmText={confirmCopy.confirm}
          onConfirm={submitChanges}
          onClose={() => setIsConfirmOpen(false)}
        />
      )}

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
