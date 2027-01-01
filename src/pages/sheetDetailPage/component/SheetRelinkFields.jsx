import { useMemo, useState } from 'react'
import CancelIcon from '../../../assets/dashboard/sheet-sync-close.svg?react'
import CsvColumnSelect from '../../../components/csvColumnSelect/CsvColumnSelect'
import CsvPreview from '../../../components/csvPreview/CsvPreview'
import SheetSourcePicker from '../../../components/sheetSource/SheetSourcePicker'
import { NoticeBlock } from '../../../components/sheetSync/SheetSyncNotice'
import { findDuplicateLookupKeys } from '../../../utils/csvDuplicateKeys'
import { findUnsearchableRows } from '../../../utils/csvUnsearchableRows'
import {
  SHEET_DETAIL_COPY,
  SHEET_PERMISSION_COPY,
  SHEET_PREVIEW_COPY,
} from '../../../utils/sheetCopy'
import GooglePermissionModal from '../../formCreatePage/component/GooglePermissionModal'
import { getSheetPreviewState } from '../../sheetCreatePage/utils/sheetCreate'
import { getColumnNotice, getDroppedDisplayNotice, getSourceNotice } from '../utils/sheetEventEdit'

// 명단이 없을 때 넘기는 빈 값. 렌더마다 새 배열을 만들지 않는다.
const NO_COLUMNS = []
const NO_ROWS = []

// 다시 골라야 하는 까닭. 반영 안내와 같은 모양이다.
const toNoticeBlock = (notice) =>
  notice && <NoticeBlock tone='error' title={notice.title} lines={[{ text: notice.description }]} />

/**
 * '다시 고르기'를 눌렀을 때의 시트, 조회 항목, 미리보기 칸. 시트로 만들기와 같은 부품을 쓴다.
 * @param event 지금 저장된 페이지. 고른 것과 견주어 다시 골라야 하는 까닭을 알린다
 * @param picked SheetSourcePicker 의 value
 * @param {(update: (prev) => object) => void} onPickedChange SheetSourcePicker 의 onChange
 * @param {{ searchValue: string[], displayValue: string[], placeholders: object }} selection 고른 항목과 고친 입력 예시
 * @param {(patch: object) => void} onSelectionChange
 * @param {object} searchPlaceholders 칸에 보일 입력 예시. 서버의 예시에 고친 것을 덮어 쓴 값이다
 * @param {() => void} onReloadConnected 연결된 시트의 탭 목록을 읽지 못해 '다시 읽기'를 눌렀을 때
 */
export default function SheetRelinkFields({
  event,
  picked,
  onPickedChange,
  selection,
  onSelectionChange,
  searchPlaceholders,
  onReloadConnected,
  onGrantPermission,
  onCancel,
  cancelButtonRef,
  isLeaveConfirmOpen,
  disabled,
}) {
  const { dataset, spreadsheetId, spreadsheetName, tab, error } = picked
  const { searchValue, displayValue, placeholders } = selection
  // 권한 안내 창을 닫은 오류. 같은 오류로는 다시 열지 않는다.
  const [dismissedError, setDismissedError] = useState(null)

  // 명단 전체를 훑으므로 명단이나 조회 항목이 바뀔 때만 다시 계산한다(이름 입력 때는 다시 하지 않는다).
  const { duplicateKeyGroups, unsearchableRows } = useMemo(() => {
    if (!dataset) return {}
    const roster = { ...dataset, searchColumns: searchValue.filter((value) => value !== '선택') }
    return {
      duplicateKeyGroups: findDuplicateLookupKeys(roster),
      unsearchableRows: findUnsearchableRows(roster),
    }
  }, [dataset, searchValue])

  const previewState = getSheetPreviewState(picked)

  return (
    <>
      <SheetSourcePicker
        value={picked}
        onChange={onPickedChange}
        onGrantPermission={onGrantPermission}
        onReloadTabs={spreadsheetId === event.sheetSpreadsheetId ? onReloadConnected : undefined}
        headingAction={
          <button
            type='button'
            ref={cancelButtonRef}
            className='sheetDetail-cancelRelink'
            onClick={onCancel}
            disabled={disabled}
          >
            {SHEET_DETAIL_COPY.cancelRelink}
            <CancelIcon aria-hidden='true' />
          </button>
        }
        notice={toNoticeBlock(getSourceNotice(event, picked))}
        isLeaveConfirmOpen={isLeaveConfirmOpen}
        disabled={disabled}
      />

      <CsvColumnSelect
        columns={dataset?.headers ?? NO_COLUMNS}
        searchValue={searchValue}
        onSearchChange={(next) => onSelectionChange({ searchValue: next })}
        displayValue={displayValue}
        onDisplayChange={(next) => onSelectionChange({ displayValue: next })}
        searchPlaceholders={searchPlaceholders}
        onSearchPlaceholderChange={(column, text) =>
          onSelectionChange({ placeholders: { ...placeholders, [column]: text } })
        }
        disabled={disabled}
        duplicateKeyGroups={duplicateKeyGroups}
        unsearchableRows={unsearchableRows}
        displayNotice={getDroppedDisplayNotice(event, picked)}
        notice={toNoticeBlock(getColumnNotice(event, picked))}
      />

      <CsvPreview
        title={SHEET_PREVIEW_COPY.title}
        showDescription={false}
        fileName={dataset ? SHEET_PREVIEW_COPY.source(spreadsheetName, tab.title) : ''}
        rowCount={dataset?.rowCount ?? 0}
        savedRowCount={unsearchableRows?.searchableCount ?? null}
        columns={dataset?.headers ?? NO_COLUMNS}
        previewRows={dataset?.previewRows ?? NO_ROWS}
        emptyTitle={previewState.title}
        emptyDescription={previewState.description}
      />

      <GooglePermissionModal
        isOpen={error?.kind === 'permission' && error !== dismissedError}
        onClose={() => setDismissedError(error)}
        onConfirm={onGrantPermission}
        description={SHEET_DETAIL_COPY.permissionDescription}
        permissions={SHEET_PERMISSION_COPY.permissions}
      />
    </>
  )
}
