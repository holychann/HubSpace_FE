// 화면의 틀과 다크 테마는 파일로 만들기(CsvCreatePage)의 것을 그대로 쓰고, 다른 간격만 SheetCreatePage.css 에서 덮는다.
import '../../csvCreatePage/entry/CsvCreatePage.css'
import './SheetCreatePage.css'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { toast } from 'sonner'
import { createSheetEvent } from '../../../apis/sheetApi'
import AlertIcon from '../../../assets/button/button-alert.svg?react'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import CreateLoadingOverlay from '../../../components/createLoading/CreateLoadingOverlay'
import CreateNotice from '../../../components/createNotice/CreateNotice'
import CsvColumnSelect from '../../../components/csvColumnSelect/CsvColumnSelect'
import CsvPreview from '../../../components/csvPreview/CsvPreview'
import EventButton from '../../../components/eventButton/EventButton'
import EventInput from '../../../components/eventInput/EventInput'
import SheetSourcePicker from '../../../components/sheetSource/SheetSourcePicker'
import { findDuplicateLookupKeys } from '../../../utils/csvDuplicateKeys'
import { findUnsearchableRows } from '../../../utils/csvUnsearchableRows'
import { invalidateEventListCache } from '../../../utils/eventListCache'
import { requestGoogleConsent, useGoogleConsentReturn } from '../../../utils/googleConsent'
import { readGoogleConsentDraft } from '../../../utils/googleConsentStorage'
import { NO_SEARCH_PLACEHOLDERS } from '../../../utils/searchPlaceholders'
import {
  SHEET_CREATE_COPY,
  SHEET_PERMISSION_COPY,
  SHEET_PREVIEW_COPY,
} from '../../../utils/sheetCopy'
import { EMPTY_SHEET_SOURCE } from '../../../utils/sheetSource'
import { useLeaveGuard } from '../../../utils/useLeaveGuard'
import { submitFileEvent } from '../../csvCreatePage/utils/fileEventCreate'
import { useRevealDetails } from '../../csvCreatePage/utils/useRevealDetails'
import GooglePermissionModal from '../../formCreatePage/component/GooglePermissionModal'
import { shouldBlockFormCreateLeave } from '../../formCreatePage/utils/formCreateLeave'
import {
  getCreateFailurePlace,
  getSheetCreateError,
  getSheetPreviewState,
  getUnreadyMessage,
  setSheetCreateError,
  toSheetCreateRequest,
} from '../utils/sheetCreate'

const SheetCreateGuide = lazy(() => import('../component/SheetCreateGuide'))

const SHEET_CREATE_PATH = '/newsheet'
// dataset: 이 항목들을 고른 명단, placeholders: 조회 항목 이름 → 입력 예시
const EMPTY_SELECTION = {
  dataset: null,
  fields: ['선택', '선택', '선택'],
  columns: [],
  placeholders: NO_SEARCH_PLACEHOLDERS,
}
// 명단이 없을 때 넘기는 빈 값. 렌더마다 새 배열을 만들지 않는다.
const NO_COLUMNS = []
const NO_ROWS = []
const NO_DUPLICATE_KEY_GROUPS = []

// Google 권한 화면에 다녀왔으면 떠나기 전에 적어 둔 이름을 되살린다. 시트는 다시 고른다.
const getSavedTitle = () => {
  const savedTitle = readGoogleConsentDraft(SHEET_CREATE_PATH)?.eventTitle
  return typeof savedTitle === 'string' ? savedTitle : ''
}

export default function SheetCreatePage() {
  const [eventTitle, setEventTitle] = useState(getSavedTitle)
  const [source, setSource] = useState(EMPTY_SHEET_SOURCE)
  const [selection, setSelection] = useState(EMPTY_SELECTION)
  // 권한 안내 창을 닫은 오류. 같은 오류로는 다시 열지 않는다.
  const [dismissedError, setDismissedError] = useState(null)
  // '페이지 생성' 버튼 위에 남기는, 만들지 못한 까닭. { message, dataset } 이고 dataset 은 그때의 명단이다.
  const [createFailure, setCreateFailure] = useState(null)
  // 생성 중 막: 'idle'(없음) → 'creating'(요청 중) → 'created'(완성 장면 재생 후 이동)
  const [loadingStatus, setLoadingStatus] = useState('idle')
  const createdEventIdRef = useRef(null)
  const actionRef = useRef(null)

  const navigate = useNavigate()
  // 테마는 AdminLayout 이 Outlet 으로 넘긴다. 그 밖에서 그리면 라이트로 둔다.
  const theme = useOutletContext()?.theme === 'dark' ? 'dark' : 'light'

  const { dataset } = source
  // 명단을 읽기 전에는 이어서 고를 칸을 숨긴다. 한 번 펼치면 시트나 탭을 바꾸다 실패해도 다시 접지 않는다.
  const [showsDetails, setShowsDetails] = useState(false)
  if (dataset && !showsDetails) setShowsDetails(true)
  const detailsRef = useRevealDetails(showsDetails)
  const isSubmitting = loadingStatus !== 'idle'
  const isBusy = source.isPicking || source.status !== 'idle' || isSubmitting
  const trimmedTitle = eventTitle.trim()

  // 명단이 바뀌면 앞 명단에서 고른 항목은 버린다.
  const { fields, columns, placeholders } =
    selection.dataset === dataset ? selection : EMPTY_SELECTION
  const updateSelection = (patch) => {
    setCreateFailure(null)
    setSelection((prev) => ({
      ...(prev.dataset === dataset ? prev : EMPTY_SELECTION),
      ...patch,
      dataset,
    }))
  }
  // 시트나 탭을 바꾸면 명단이 바뀌므로 앞 명단으로 만들지 못한 까닭은 보이지 않는다.
  const failureMessage = createFailure?.dataset === dataset ? createFailure?.message : null

  // 배너가 생기면 버튼이 아래로 밀려 모바일에서 고정 푸터에 가린다. 다시 누를 수 있게 버튼을 보이는 자리로 옮긴다.
  useEffect(() => {
    if (failureMessage) actionRef.current?.scrollIntoView({ block: 'nearest' })
  }, [failureMessage])

  const handleTitleChange = (e) => {
    setCreateFailure(null)
    setEventTitle(e.target.value)
  }
  const validFields = useMemo(() => fields.filter((field) => field !== '선택'), [fields])

  // 명단 전체를 훑으므로 명단이나 조회 항목이 바뀔 때만 다시 계산한다(이름 입력 때는 다시 하지 않는다).
  const duplicateKeyGroups = useMemo(
    () =>
      dataset
        ? findDuplicateLookupKeys({
            headers: dataset.headers,
            rows: dataset.rows,
            searchColumns: validFields,
          })
        : NO_DUPLICATE_KEY_GROUPS,
    [dataset, validFields],
  )
  const unsearchableRows = useMemo(
    () =>
      dataset
        ? findUnsearchableRows({
            headers: dataset.headers,
            rows: dataset.rows,
            searchColumns: validFields,
          })
        : null,
    [dataset, validFields],
  )

  // 이름을 적었거나 시트를 고른 뒤에는 실수로 화면을 떠나지 않게 한다. 생성 성공이 확정된 뒤에만 푼다.
  // Google 권한 화면에서 돌아와 주소의 쿼리만 지우는 이동(useGoogleConsentReturn)은 shouldBlockFormCreateLeave 가 통과시킨다.
  const hasDraft =
    (trimmedTitle !== '' || source.spreadsheetId !== null) && loadingStatus !== 'created'
  const { blocker, allowLeaveRef } = useLeaveGuard(hasDraft, shouldBlockFormCreateLeave)

  useGoogleConsentReturn(SHEET_CREATE_PATH)

  const handleGrantPermission = () => {
    // 이름은 적어 두었다가 돌아오면 되살리므로, Google 권한 화면으로 떠날 때 브라우저 확인창을 띄우지 않는다.
    allowLeaveRef.current = true
    requestGoogleConsent({ eventTitle }, SHEET_CREATE_PATH)
  }

  // 입력값을 검사한 뒤 바로 생성 요청을 보낸다. 실패하면 입력값을 유지해 바로 다시 시도할 수 있게 한다.
  const handleCreate = async () => {
    if (isBusy) return

    setCreateFailure(null)
    if (!trimmedTitle) {
      toast.error('페이지 이름을 입력해주세요.', { duration: 2000 })
      return
    }

    // 명단이 없으면 고를 조회 항목도 없으므로 항목 안내보다 먼저 알린다.
    const unreadyMessage = getUnreadyMessage(source)
    if (unreadyMessage) {
      toast.error(unreadyMessage, { duration: 2000 })
      return
    }

    if (validFields.length < 2 || new Set(validFields).size !== validFields.length) {
      toast.error('조회에 사용할 정보를 2개 이상, 중복 없이 선택해주세요.', { duration: 2000 })
      return
    }

    setLoadingStatus('creating')
    try {
      const response = await submitFileEvent({
        send: () =>
          createSheetEvent(
            toSheetCreateRequest({
              eventTitle: trimmedTitle,
              source,
              searchColumns: validFields,
              displayColumns: columns,
              searchPlaceholders: placeholders,
            }),
          ),
        invalidateCache: invalidateEventListCache,
      })
      createdEventIdRef.current = response.data?.eventId ?? null
      // 완성 장면의 "만들어졌어요!"와 대시보드의 카드 강조가 완료 토스트를 대신한다.
      setLoadingStatus('created')
    } catch (err) {
      setLoadingStatus('idle')
      const createError = getSheetCreateError(err, source.tab.title)
      setSource((prev) => setSheetCreateError(prev, createError))
      const { message } = createError
      const place = getCreateFailurePlace(createError)
      if (place === 'toast') toast.error(message, { duration: 2000 })
      if (place === 'banner') setCreateFailure({ message, dataset })
    }
  }

  // 완성 장면이 끝난 뒤. 생성이 끝났으므로 이탈 확인 없이 옮긴다.
  const handleCreated = () => {
    allowLeaveRef.current = true
    const eventId = createdEventIdRef.current
    navigate('/dashboard', eventId ? { state: { created: { eventId } } } : undefined)
  }

  const previewState = getSheetPreviewState(source)

  return (
    <div className='csvCreate sheetCreate'>
      <CreateLoadingOverlay status={loadingStatus} theme={theme} onFinish={handleCreated} />
      <div className='csvCreate-container' inert={isSubmitting}>
        <div className='csvCreate-header'>
          <div className='csvCreate-title'>{SHEET_CREATE_COPY.pageTitle}</div>
        </div>

        <section className='csvCreate-preview' aria-label='시트 조회 페이지 생성 안내'>
          <Suspense fallback={<div className='csvCreate-guide' />}>
            <SheetCreateGuide />
          </Suspense>
        </section>

        <div className={`csvCreate-name ${trimmedTitle ? 'csvCreate-name--filled' : ''}`}>
          <EventInput value={eventTitle} onChange={handleTitleChange} />
        </div>

        <SheetSourcePicker
          value={source}
          onChange={setSource}
          onGrantPermission={handleGrantPermission}
          isLeaveConfirmOpen={blocker.state === 'blocked'}
          disabled={isSubmitting}
        />

        {showsDetails && (
          <div className='csvCreate-details' ref={detailsRef}>
            <CsvColumnSelect
              columns={dataset?.headers ?? NO_COLUMNS}
              searchValue={fields}
              onSearchChange={(next) => updateSelection({ fields: next })}
              displayValue={columns}
              onDisplayChange={(next) => updateSelection({ columns: next })}
              searchPlaceholders={placeholders}
              onSearchPlaceholderChange={(column, text) =>
                updateSelection({ placeholders: { ...placeholders, [column]: text } })
              }
              duplicateKeyGroups={duplicateKeyGroups}
              unsearchableRows={unsearchableRows}
            />

            <CsvPreview
              title={SHEET_PREVIEW_COPY.title}
              description={SHEET_PREVIEW_COPY.description}
              fileName={
                dataset ? SHEET_PREVIEW_COPY.source(source.spreadsheetName, source.tab.title) : ''
              }
              rowCount={dataset?.rowCount ?? 0}
              savedRowCount={unsearchableRows?.searchableCount ?? null}
              columns={dataset?.headers ?? NO_COLUMNS}
              previewRows={dataset?.previewRows ?? NO_ROWS}
              emptyTitle={previewState.title}
              emptyDescription={previewState.description}
            />

            {/* 만들기 직전에 읽도록 버튼 바로 위에 둔다. */}
            <div className='csvCreate-notice'>
              <CreateNotice title='확인해주세요' items={SHEET_CREATE_COPY.noticeItems} />
            </div>

            {failureMessage && (
              <div className='sheetCreate-alert' role='alert'>
                <AlertIcon className='sheetCreate-alert__icon' aria-hidden='true' />
                <span>{failureMessage}</span>
              </div>
            )}

            <div className='csvCreate-action' ref={actionRef}>
              <EventButton
                variant='navy'
                text={isSubmitting ? '생성 중...' : '페이지 생성'}
                onClick={handleCreate}
                disabled={isBusy}
                isLoading={isSubmitting}
              />
            </div>
          </div>
        )}
      </div>

      <GooglePermissionModal
        isOpen={source.error?.kind === 'permission' && source.error !== dismissedError}
        onClose={() => setDismissedError(source.error)}
        onConfirm={handleGrantPermission}
        description={SHEET_PERMISSION_COPY.description}
        permissions={SHEET_PERMISSION_COPY.permissions}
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
