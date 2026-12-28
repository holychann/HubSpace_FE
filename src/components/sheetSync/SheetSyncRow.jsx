import './sheetSync.css'
import ExternalIcon from '../../assets/button/button-external.svg?react'
import googleSheetIcon from '../../assets/create/create-google-sheet.png'
import ReloadIcon from '../../assets/create/create-reload.svg?react'
import { formatShortTime } from '../../utils/serverTime'
import { SHEET_PREVIEW_COPY, SHEET_ROW_COPY } from '../../utils/sheetCopy'
import { getSheetUrl } from '../../utils/sheetDataset'
import { useSheetSync } from './useSheetSync'

/**
 * 연결된 시트와 마지막 반영 시각, '시트 내용 반영' 버튼. 결과는 아래에 두는 SheetSyncNotice 가 보여 준다.
 * 시트를 여는 링크는 하나만 두고 안의 내용만 CSS 로 바꾼다. 데스크톱은 탭 이름까지 링크에 들어가고,
 * 모바일(767px 이하)은 탭 이름이 아래 줄로 내려간다.
 */
export default function SheetSyncRow({ event }) {
  const { isSyncing, canSync, announcementId, buttonId, sync } = useSheetSync(event)
  const { fileName, sheetTabName } = event
  const fullName = SHEET_PREVIEW_COPY.source(fileName, sheetTabName)

  return (
    <div className='sheetSyncRow'>
      {isSyncing && <span className='sheetSyncRow__progress' aria-hidden='true' />}
      <a
        className='sheetSyncRow__link'
        href={getSheetUrl(event.sheetSpreadsheetId, event.sheetTabId)}
        target='_blank'
        rel='noopener noreferrer'
        aria-label={SHEET_ROW_COPY.openLabel(fullName)}
        title={fullName}
      >
        <img className='sheetSyncRow__sheetIcon' src={googleSheetIcon} alt='' />
        <span className='sheetSyncRow__name'>{fileName}</span>
        <span className='sheetSyncRow__slash sheetSyncRow__wideOnly'>/</span>
        <span className='sheetSyncRow__tab sheetSyncRow__wideOnly'>{sheetTabName}</span>
        <ExternalIcon className='sheetSyncRow__openIcon' aria-hidden='true' />
      </a>
      <div className='sheetSyncRow__info'>
        <span className='sheetSyncRow__tab sheetSyncRow__narrowOnly'>{sheetTabName}</span>
        <span className='sheetSyncRow__time'>
          {SHEET_ROW_COPY.syncedAt(formatShortTime(event.sheetSyncedAt))}
        </span>
      </div>
      {/* disabled 로 끄면 누른 버튼에서 키보드 포커스가 사라지고 꺼진 까닭도 읽히지 않는다. 누르는 것은 스토어가 막는다. */}
      <button
        type='button'
        id={buttonId}
        className='sheetSyncRow__button'
        aria-disabled={!canSync}
        aria-describedby={canSync ? undefined : announcementId}
        onClick={sync}
      >
        {!isSyncing && <ReloadIcon className='sheetSyncRow__buttonIcon' aria-hidden='true' />}
        {isSyncing ? SHEET_ROW_COPY.syncing : SHEET_ROW_COPY.sync}
      </button>
    </div>
  )
}
