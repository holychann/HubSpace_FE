import './sheetSync.css'
import ExternalIcon from '../../assets/button/button-external.svg?react'
import googleSheetIcon from '../../assets/create/create-google-sheet.png'
import ReloadIcon from '../../assets/create/create-reload.svg?react'
import { formatShortTime } from '../../utils/serverTime'
import { SHEET_PREVIEW_COPY, SHEET_ROW_COPY } from '../../utils/sheetCopy'
import { getSheetUrl } from '../../utils/sheetDataset'
import { useSheetSync } from './useSheetSync'

/**
 * 시트를 여는 링크, 마지막 반영 시각, '시트 내용 반영' 버튼. 결과는 아래에 두는 SheetSyncNotice 가 보여 준다.
 * 대시보드 카드는 시트 이름을 제목 아래에 적으므로(EventItem) 여기에는 '시트 열기'만 둔다.
 * @param {boolean} showsName 시트 이름과 탭 이름도 이 줄에 적는다. 상세정보에서 쓰고, 이름이 시트를 여는 링크가 된다
 * @param {() => void} onSync 켜진 반영 버튼을 눌렀을 때 함께 부른다
 */
export default function SheetSyncRow({ event, showsName = false, onSync }) {
  const { isSyncing, canSync, cooldownText, announcement, announcementId, buttonId, sync } =
    useSheetSync(event)
  const isCoolingDown = cooldownText !== null
  const { fileName, sheetTabName } = event
  const fullName = SHEET_PREVIEW_COPY.source(fileName, sheetTabName)
  const linkProps = {
    href: getSheetUrl(event.sheetSpreadsheetId, event.sheetTabId),
    target: '_blank',
    rel: 'noopener noreferrer',
    'aria-label': SHEET_ROW_COPY.openLabel(fullName),
    title: fullName,
  }
  const syncedTime = (
    <span className='sheetSyncRow__time'>
      {SHEET_ROW_COPY.syncedAt(formatShortTime(event.sheetSyncedAt))}
    </span>
  )

  const getButtonText = () => {
    if (isSyncing) return SHEET_ROW_COPY.syncing
    return isCoolingDown ? SHEET_ROW_COPY.syncCooldown(cooldownText) : SHEET_ROW_COPY.sync
  }

  const handleSync = () => {
    if (canSync) onSync?.()
    sync()
  }

  return (
    <div className='sheetSyncRow'>
      {isSyncing && <span className='sheetSyncRow__progress' aria-hidden='true' />}
      {showsName ? (
        <>
          <a className='sheetSyncRow__nameLink' {...linkProps}>
            <img className='sheetSyncRow__sheetIcon' src={googleSheetIcon} alt='' />
            <span className='sheetSyncRow__name'>{fileName}</span>
            <ExternalIcon className='sheetSyncRow__nameLinkIcon' aria-hidden='true' />
          </a>
          <div className='sheetSyncRow__info'>
            <span className='sheetSyncRow__tab'>{sheetTabName}</span>
            {syncedTime}
          </div>
        </>
      ) : (
        <>
          {syncedTime}
          <a className='sheetSyncRow__open' {...linkProps}>
            {SHEET_ROW_COPY.open}
            <ExternalIcon className='sheetSyncRow__openIcon' aria-hidden='true' />
          </a>
        </>
      )}
      {/* disabled 로 끄면 누른 버튼에서 키보드 포커스가 사라지고 꺼진 까닭도 읽히지 않는다. 누르는 것은 스토어가 막는다. */}
      <button
        type='button'
        id={buttonId}
        className={`sheetSyncRow__button${isCoolingDown ? ' sheetSyncRow__button--cooldown' : ''}`}
        aria-disabled={!canSync}
        // 초마다 바뀌는 글자 대신 바뀌지 않는 이름을 준다. 누른 뒤에도 포커스가 있어 매초 읽는 낭독기가 있다.
        aria-label={isCoolingDown ? SHEET_ROW_COPY.syncCooldownLabel : undefined}
        // 안내를 닫았거나 화면을 열 때부터 잠겼으면 읽을 글이 없다.
        aria-describedby={!canSync && announcement ? announcementId : undefined}
        onClick={handleSync}
      >
        {!isSyncing && !isCoolingDown && (
          <ReloadIcon className='sheetSyncRow__buttonIcon' aria-hidden='true' />
        )}
        {getButtonText()}
      </button>
    </div>
  )
}
