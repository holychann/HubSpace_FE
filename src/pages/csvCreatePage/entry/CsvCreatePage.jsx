import './CsvCreatePage.css'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import EventInput from '../../../components/eventInput/EventInput'
import EventButton from '../../../components/eventButton/EventButton'
import CsvFileUpload from '../../../components/csvFileUpload/CsvFileUpload'
import CsvColumnSelect from '../../../components/csvColumnSelect/CsvColumnSelect'
import CsvPreview from '../../../components/csvPreview/CsvPreview'
import ConfirmModal from '../../../components/confirmModal/ConfirmModal'
import FileDropOverlay from '../../../components/fileDropOverlay/FileDropOverlay'
import { toast } from 'sonner'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { getCreateErrorToastMs } from '../../../apis/requestTimeout'
import { createFileEvent } from '../apis/createFileEvent'
import { getFileCreateErrorMessage } from '../utils/fileEventCreate'
import { useRevealDetails } from '../utils/useRevealDetails'
import CreateNotice from '../../../components/createNotice/CreateNotice'
import CreateLoadingOverlay from '../../../components/createLoading/CreateLoadingOverlay'
import { parseCsvDataset } from '../../../utils/csvDatasetParser'
import { findDuplicateLookupKeys } from '../../../utils/csvDuplicateKeys'
import { findUnsearchableRows } from '../../../utils/csvUnsearchableRows'
import {
  convertExcelFile,
  isExcelFileName,
  isUploadFileName,
  isUploadSize,
  sheetNotice,
  UPLOAD_SIZE_ERROR,
  UPLOAD_TYPE_ERROR,
} from '../../../utils/excelFile'
import { NO_SEARCH_PLACEHOLDERS, toSearchPlaceholders } from '../../../utils/searchPlaceholders'
import { useLeaveGuard } from '../../../utils/useLeaveGuard'
import { useWindowFileDrop } from '../../../utils/useWindowFileDrop'

const FileCreateGuide = lazy(() => import('../component/FileCreateGuide'))

const FILE_NOTICES = [
  {
    title: '선택한 항목만 서버에 저장돼요',
    description:
      '조회에 사용할 항목과 결과에 표시할 항목만 저장됩니다. 선택하지 않은 항목은 저장되지 않습니다.',
  },
  {
    title: '페이지를 만들고 30일 후에 자동으로 종료돼요',
    description:
      '만료일이 지나면 조회가 자동으로 종료되며, 종료된 페이지는 종료된 페이지 목록에서 확인할 수 있습니다.',
  },
]

const EMPTY_SEARCH_VALUE = ['선택', '선택', '선택']
// 파일이 없을 때 넘기는 빈 값. 렌더마다 새 배열을 만들지 않는다.
const NO_COLUMNS = []
const NO_ROWS = []
const NO_DUPLICATE_KEY_GROUPS = []

export default function CsvCreatePage() {
  const [eventTitle, setEventTitle] = useState('')
  // 생성에 쓸 파일. 검증을 통과한 파일만 담는다.
  const [dataset, setDataset] = useState(null)
  // 파일을 읽기 전에는 이어서 고를 칸을 숨긴다. 한 번 펼치면 파일을 바꾸다 실패해도 다시 접지 않는다.
  const [showsDetails, setShowsDetails] = useState(false)
  if (dataset && !showsDetails) setShowsDetails(true)
  const detailsRef = useRevealDetails(showsDetails)
  const [fileError, setFileError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isReading, setIsReading] = useState(false)
  // 생성 중 막: 'idle'(없음) → 'creating'(요청 중) → 'created'(완성 장면 재생 후 이동)
  const [loadingStatus, setLoadingStatus] = useState('idle')
  // 완성 장면이 끝난 뒤 할 이동
  const finishCreateRef = useRef(null)
  // 연속으로 파일을 첨부하면 마지막 파일의 읽기 결과만 반영한다.
  const readRequestRef = useRef(0)

  // 폼 생성 필드 (3개)
  const [selectedFields, setSelectedFields] = useState(EMPTY_SEARCH_VALUE)

  // 조회 표시 필드
  const [selectedColumns, setSelectedColumns] = useState([])

  // 조회 항목 이름 → 입력 예시
  const [searchPlaceholders, setSearchPlaceholders] = useState(NO_SEARCH_PLACEHOLDERS)

  const navigate = useNavigate()
  // 테마는 AdminLayout 이 Outlet 으로 넘긴다. 그 밖에서 그리면 라이트로 둔다.
  const theme = useOutletContext()?.theme === 'dark' ? 'dark' : 'light'
  const trimmedTitle = eventTitle.trim()

  // 실제 선택된 필드만
  const validFields = useMemo(() => selectedFields.filter((v) => v !== '선택'), [selectedFields])

  // 명단 전체를 훑으므로 파일이나 조회 항목이 바뀔 때만 다시 계산한다(이름 입력 때는 다시 하지 않는다).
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

  // 이름을 적었거나 파일을 첨부한 뒤에는 실수로 화면을 떠나지 않게 한다. 생성 성공이 확정된 뒤에만 푼다.
  const hasDraft = (trimmedTitle !== '' || dataset !== null) && loadingStatus !== 'created'
  const { blocker, allowLeaveRef } = useLeaveGuard(hasDraft)

  /* =========================
     파일 읽기 (엑셀 → CSV 변환 → 전체 검증)
     클릭 선택과 드롭이 함께 쓴다. 파일 변경 화면과 같은 파서(parseCsvDataset)로 서버와 같은 규칙을 미리 검사한다.
     엑셀은 첫 번째 시트를 CSV 로 바꿔 검증하고, 서버에도 바꾼 CSV 를 보낸다. 이름은 원래 파일 이름을 둔다.
  ========================= */
  const handleFileSelect = async (file) => {
    if (isSubmitting) return

    const requestId = readRequestRef.current + 1
    readRequestRef.current = requestId

    // 이전 파일과 그 파일에서 고른 항목이 실수로 전송되지 않게 읽기 전에 비운다.
    setDataset(null)
    setFileError(null)
    setSelectedFields(EMPTY_SEARCH_VALUE)
    setSelectedColumns([])
    setSearchPlaceholders(NO_SEARCH_PLACEHOLDERS)
    setIsReading(true)

    try {
      // 파일 선택 창에서 '모든 파일'을 고르거나 끌어다 놓아 엑셀이 아닌 파일을 올릴 수 있으므로 여기서 막는다.
      if (!isUploadFileName(file.name)) throw new Error(UPLOAD_TYPE_ERROR)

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
      // 행이 너무 많은 명단은 열을 지워도 올릴 수 없으므로, 행 수를 보는 파서를 지난 뒤에 잰다.
      if (!isUploadSize(dataFile.size)) throw new Error(UPLOAD_SIZE_ERROR)
      if (readRequestRef.current !== requestId) return

      setDataset({ ...parsed, file: dataFile, fileName: file.name, fileNote })
    } catch (err) {
      if (readRequestRef.current !== requestId) return
      setFileError(`${file.name}: ${err.message}`)
    } finally {
      if (readRequestRef.current === requestId) setIsReading(false)
    }
  }

  // 화면 전체 드래그 업로드. 생성 요청 중이거나 이탈 확인 모달이 떠 있으면 받지 않는다.
  const isDragging = useWindowFileDrop({
    disabled: isSubmitting || blocker.state === 'blocked',
    onFile: handleFileSelect,
  })

  // 입력값을 검사한 뒤 바로 생성 요청을 보낸다. 실패하면 입력값을 유지해 바로 다시 시도할 수 있게 한다.
  const handleCreateCsv = async () => {
    if (isSubmitting || isReading) return

    if (!trimmedTitle) {
      toast.error('페이지 이름을 입력해주세요.', { duration: 2000 })
      return
    }

    // 파일이 없으면 고를 조회 항목도 없으므로 항목 안내보다 먼저 알린다.
    if (!dataset) {
      toast.error('파일을 먼저 첨부해주세요.', { duration: 2000 })
      return
    }

    if (
      validFields.length < 2 ||
      validFields.length > 3 ||
      new Set(validFields).size !== validFields.length
    ) {
      toast.error('조회에 사용할 정보를 2개 이상, 중복 없이 선택해주세요.', {
        duration: 2000,
      })
      return
    }

    // 성공하면 완성 장면 뒤 화면을 옮기므로 버튼을 되돌리지 않는다.
    let created = false
    try {
      setIsSubmitting(true)
      setLoadingStatus('creating')

      await createFileEvent({
        file: dataset.file,
        eventTitle: trimmedTitle,
        count: dataset.rowCount,
        searchColumns: validFields,
        displayColumns: selectedColumns.length ? selectedColumns : null,
        searchPlaceholders: toSearchPlaceholders(validFields, searchPlaceholders),
      })

      // 완성 장면의 "만들어졌어요!"가 완료 토스트를 대신한다.
      created = true
      finishCreateRef.current = () => {
        // 생성이 끝났으므로 이탈 확인 없이 옮긴다.
        allowLeaveRef.current = true
        navigate('/dashboard')
      }
      setLoadingStatus('created')
    } catch (err) {
      // 오버레이만 닫고 입력값은 그대로 두어 바로 다시 시도할 수 있게 한다.
      setLoadingStatus('idle')
      toast.error(getFileCreateErrorMessage(err), { duration: getCreateErrorToastMs(err) })
    } finally {
      if (!created) setIsSubmitting(false)
    }
  }

  return (
    <div className='csvCreate'>
      {isDragging && <FileDropOverlay />}
      <CreateLoadingOverlay
        status={loadingStatus}
        theme={theme}
        onFinish={() => finishCreateRef.current?.()}
      />
      <div className='csvCreate-container' inert={loadingStatus !== 'idle'}>
        {/* ================= Header ================= */}
        <div className='csvCreate-header'>
          <div className='csvCreate-title'>새 조회 페이지 생성 - FILE</div>
        </div>

        <section className='csvCreate-preview' aria-label='파일 조회 페이지 생성 안내'>
          <Suspense fallback={<div className='csvCreate-guide' />}>
            <FileCreateGuide />
          </Suspense>
        </section>

        <h2 className='csvCreate-inputDivider'>File Info</h2>

        {/* ================= Event Name ================= */}
        <div className={`csvCreate-name ${trimmedTitle ? 'csvCreate-name--filled' : ''}`}>
          <EventInput value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} />
        </div>

        {/* ================= File Upload ================= */}
        <CsvFileUpload
          inputId='csvCreateFileInput'
          fileName={dataset?.fileName ?? ''}
          isReading={isReading}
          error={fileError}
          disabled={isSubmitting}
          allowDrop
          fileNote={dataset?.fileNote ?? null}
          onFileSelect={handleFileSelect}
        />

        {showsDetails && (
          <div className='csvCreate-details' ref={detailsRef}>
            {/* ================= Form Fields ================= */}
            <CsvColumnSelect
              columns={dataset?.headers ?? NO_COLUMNS}
              searchValue={selectedFields}
              onSearchChange={setSelectedFields}
              displayValue={selectedColumns}
              onDisplayChange={setSelectedColumns}
              searchPlaceholders={searchPlaceholders}
              onSearchPlaceholderChange={(column, text) =>
                setSearchPlaceholders((prev) => ({ ...prev, [column]: text }))
              }
              duplicateKeyGroups={duplicateKeyGroups}
              unsearchableRows={unsearchableRows}
            />

            {/* ================= File Preview ================= */}
            <CsvPreview
              fileName={dataset?.fileName ?? ''}
              rowCount={dataset?.rowCount ?? 0}
              savedRowCount={unsearchableRows?.searchableCount ?? null}
              columns={dataset?.headers ?? NO_COLUMNS}
              previewRows={dataset?.previewRows ?? NO_ROWS}
            />

            {/* 만들기 직전에 읽도록 버튼 바로 위에 둔다. */}
            <div className='csvCreate-notice'>
              <CreateNotice title='확인해주세요' items={FILE_NOTICES} />
            </div>

            <div className='csvCreate-action'>
              <EventButton
                variant='navy'
                text={isSubmitting ? '생성 중...' : '페이지 생성'}
                onClick={handleCreateCsv}
                disabled={isReading || isSubmitting}
                isLoading={isSubmitting}
              />
            </div>
          </div>
        )}
      </div>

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
