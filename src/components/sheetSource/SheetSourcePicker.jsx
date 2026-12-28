import './SheetSourcePicker.css'
import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { fetchSheetPickerToken, fetchSheetRows, fetchSheetTabs } from '../../apis/sheetApi'
import AlertIcon from '../../assets/button/button-alert.svg?react'
import CheckIcon from '../../assets/create/create-check.svg?react'
import ChevronIcon from '../../assets/create/create-chevron.svg?react'
import googleSheetIcon from '../../assets/create/create-google-sheet.png'
import ReloadIcon from '../../assets/create/create-reload.svg?react'
import {
  EMPTY_SHEET_SOURCE,
  getOnlyTab,
  getVisibleTabs,
  leaveMissingTab,
  toSheetPickError,
  toSheetReadError,
} from '../../pages/sheetCreatePage/utils/sheetCreate'
import { getAuthSessionId } from '../../utils/authStorage'
import { pickSpreadsheet } from '../../utils/googlePicker'
import { GOOGLE_PERMISSION_LINK, SHEET_SOURCE_COPY } from '../../utils/sheetCopy'
import { toSheetDataset } from '../../utils/sheetDataset'
import { createSessionSingleFlight } from '../../utils/singleFlight'

// 탭을 빠르게 오가며 같은 탭을 다시 고르거나, 토큰을 기다리다 나갔다 돌아와 다시 누르면 먼저 보낸 요청의 답을 함께 기다린다.
const singleFlight = createSessionSingleFlight(getAuthSessionId)

// 다시 읽어 볼 수 있는 오류. 나머지는 다른 시트를 고르거나 권한을 허용해야 풀린다.
const RELOADABLE_ERRORS = ['content', 'tooLarge', 'retry', 'tabMissing']
const PERMISSION_ERRORS = ['permission', 'reconnect']

const Spinner = () => <span className='sheetSource__spinner' aria-hidden='true' />

/**
 * 구글 시트와 탭을 고르고 명단을 읽는 칸. 시트로 만들기와 상세정보의 '다시 고르기'가 함께 쓴다.
 * 읽은 것은 모두 value 에 담겨 있어 value 만으로 그린다.
 * @param {typeof EMPTY_SHEET_SOURCE} value 고른 시트, 탭, 명단과 읽는 상태
 * @param {(update: (prev) => object) => void} onChange useState 의 set 함수처럼 앞 값을 받는 함수를 넘긴다.
 *   늦게 온 답이 그사이 바뀐 값을 덮지 않게 한다
 * @param {() => void} onGrantPermission 'Google 권한 허용하기'를 눌렀을 때. 입력값을 두고 구글로 가는 일은 화면이 한다
 */
export default function SheetSourcePicker({
  value,
  onChange,
  onGrantPermission,
  disabled = false,
}) {
  const { spreadsheetId, spreadsheetName, tabs, tab, dataset, status, isPicking, error } = value
  // 모바일에서만 쓰는 상태다. 탭을 고르면 목록이 접히고, 탭이 많으면 앞의 몇 개만 보인다.
  const [isListOpen, setIsListOpen] = useState(false)
  const [showsAllTabs, setShowsAllTabs] = useState(false)
  const titleId = useId()

  // 마지막으로 부탁한 읽기의 답만 쓴다.
  const requestRef = useRef(0)
  // 화면을 떠나면 취소되는 신호. 늦게 온 답을 버리고 구글 파일 선택 창을 닫는다.
  const leaveSignalRef = useRef(null)
  const pickButtonRef = useRef(null)
  const changeTabRef = useRef(null)
  const selectedTabRef = useRef(null)
  const wasPickingRef = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    leaveSignalRef.current = controller.signal
    return () => controller.abort()
  }, [])

  // 막아 둔 동안 버튼이 포커스를 잃는다. 선택 창을 닫으면 누르던 자리로 돌려준다.
  useEffect(() => {
    if (wasPickingRef.current && !isPicking && document.activeElement === document.body) {
      pickButtonRef.current?.focus()
    }
    wasPickingRef.current = isPicking
  }, [isPicking])

  const update = (patch) => onChange((prev) => ({ ...prev, ...patch }))

  const startRequest = () => {
    requestRef.current += 1
    const requestId = requestRef.current
    return () => !leaveSignalRef.current.aborted && requestRef.current === requestId
  }

  const readRows = async (id, nextTab) => {
    const isCurrent = startRequest()
    update({ tab: nextTab, dataset: null, error: null, status: 'rows' })

    try {
      const { rows } = await singleFlight(`rows:${id}:${nextTab.sheetId}`, () =>
        fetchSheetRows(id, nextTab.sheetId),
      )
      if (!isCurrent()) return
      const result = toSheetDataset(rows, nextTab.title)
      update({
        status: 'idle',
        dataset: result.dataset ?? null,
        error: result.error ? { kind: 'content', message: result.error } : null,
      })
    } catch (readError) {
      if (!isCurrent()) return
      const nextError = toSheetReadError(readError, nextTab.title)
      onChange((prev) => ({
        ...(nextError.kind === 'tabMissing' ? leaveMissingTab(prev) : prev),
        status: 'idle',
        error: nextError,
      }))
    }
  }

  const readTabs = async (sheet) => {
    const isCurrent = startRequest()
    setIsListOpen(false)
    setShowsAllTabs(false)
    // 앞 시트의 탭, 명단, 오류를 남기지 않는다.
    update({ ...EMPTY_SHEET_SOURCE, ...sheet, status: 'tabs' })

    try {
      const { tabs: nextTabs } = await singleFlight(`tabs:${sheet.spreadsheetId}`, () =>
        fetchSheetTabs(sheet.spreadsheetId),
      )
      if (!isCurrent()) return
      update({ tabs: nextTabs, status: 'idle' })
      const onlyTab = getOnlyTab(nextTabs)
      if (onlyTab) readRows(sheet.spreadsheetId, onlyTab)
    } catch (readError) {
      if (isCurrent()) update({ status: 'idle', error: toSheetReadError(readError) })
    }
  }

  const handlePick = async () => {
    update({ isPicking: true, error: error?.kind === 'picker' ? null : error })

    let sheet = null
    let pickError = null
    try {
      const access = await singleFlight('picker-token', fetchSheetPickerToken)
      sheet = await pickSpreadsheet(access, leaveSignalRef.current)
    } catch (err) {
      pickError = toSheetPickError(err)
    }
    if (leaveSignalRef.current.aborted) return

    if (sheet) readTabs({ spreadsheetId: sheet.id, spreadsheetName: sheet.name })
    else update({ isPicking: false, ...(pickError && { error: pickError }) })
  }

  const handleReload = () => {
    if (tab) readRows(spreadsheetId, tab)
    else readTabs({ spreadsheetId, spreadsheetName })
  }

  // 모바일의 탭 목록은 접히고 펼쳐질 때 누른 버튼이 사라진다. 바로 그린 뒤 이어서 쓸 버튼으로 포커스를 옮긴다.
  const handleTabClick = (nextTab) => {
    // 이미 읽었거나 읽는 중인 탭은 다시 읽지 않는다. 읽지 못한 탭은 다시 누르면 읽는다.
    const isSameTab = nextTab.sheetId === tab?.sheetId
    flushSync(() => {
      setIsListOpen(false)
      if (!isSameTab || !(dataset || status === 'rows')) readRows(spreadsheetId, nextTab)
    })
    // 데스크톱에는 이 버튼이 보이지 않아 포커스가 누른 탭에 그대로 있다.
    changeTabRef.current?.focus()
  }

  const handleListOpen = () => {
    flushSync(() => setIsListOpen(true))
    selectedTabRef.current?.focus()
  }

  const handleShowAllTabs = (event) => {
    const firstFolded = event.currentTarget.parentElement.querySelector('.sheetSource__tab--folded')
    flushSync(() => setShowsAllTabs(true))
    firstFolded?.focus()
  }

  const isBlocked = disabled || isPicking
  const isReadingRows = status === 'rows'
  const { visible, moreLabel } = showsAllTabs
    ? { visible: tabs, moreLabel: null }
    : getVisibleTabs(tabs, tab)
  // 탭이 하나뿐이면 고를 것이 없으므로 탭 줄을 두지 않고 시트 이름 아래에 명단을 적는다.
  const hasTabRow = tabs.length > 1 || (tabs.length === 1 && !tab)
  const rowStatus = isReadingRows ? (
    <span className='sheetSource__reading'>
      <Spinner />
      {SHEET_SOURCE_COPY.loadingRows}
    </span>
  ) : (
    dataset && SHEET_SOURCE_COPY.rowCount(dataset.rowCount)
  )

  let statusText = ''
  if (status === 'tabs') statusText = SHEET_SOURCE_COPY.loadingTabs
  else if (isReadingRows) statusText = SHEET_SOURCE_COPY.loadingRows
  else if (dataset) statusText = SHEET_SOURCE_COPY.rowCount(dataset.rowCount)

  let step = null
  if (!spreadsheetId) step = SHEET_SOURCE_COPY.pickSheetFirst
  else if (hasTabRow && !tab) step = SHEET_SOURCE_COPY.pickTab

  return (
    <section className='sheetSource' aria-labelledby={titleId}>
      {/* 화면 낭독기가 바뀐 상태를 읽도록 늘 둔다. 보이는 글자는 폭에 따라 자리가 달라 따로 그린다. */}
      <div className='sheetSource__live' role='status'>
        {statusText}
      </div>
      <div className='sheetSource__heading'>
        <div id={titleId} className='sheetSource__title'>
          {SHEET_SOURCE_COPY.title}
        </div>
        {step && (
          <div className={`sheetSource__step ${spreadsheetId ? 'sheetSource__step--tab' : ''}`}>
            {step}
          </div>
        )}
      </div>

      <div className={`sheetSource__box ${error && !dataset ? 'sheetSource__box--error' : ''}`}>
        <div className={`sheetSource__sheet ${spreadsheetId ? '' : 'sheetSource__sheet--empty'}`}>
          <img className='sheetSource__sheetIcon' src={googleSheetIcon} alt='' />
          <div className='sheetSource__sheetText'>
            {spreadsheetId ? (
              <div className='sheetSource__sheetName'>{spreadsheetName}</div>
            ) : (
              <div className='sheetSource__emptyText'>{SHEET_SOURCE_COPY.empty}</div>
            )}
            {tab && !hasTabRow && rowStatus && (
              <div className='sheetSource__sheetStatus'>{rowStatus}</div>
            )}
          </div>
          <button
            type='button'
            ref={pickButtonRef}
            className={spreadsheetId ? 'sheetSource__change' : 'sheetSource__pick'}
            onClick={handlePick}
            disabled={isBlocked}
            aria-label={spreadsheetId ? SHEET_SOURCE_COPY.changeSheet : undefined}
          >
            {spreadsheetId ? (
              <>
                <span className='sheetSource__wideOnly'>{SHEET_SOURCE_COPY.changeSheet}</span>
                <span className='sheetSource__narrowOnly'>
                  {SHEET_SOURCE_COPY.changeSheetMobile}
                </span>
              </>
            ) : (
              SHEET_SOURCE_COPY.pickSheet
            )}
          </button>
        </div>

        {status === 'tabs' && (
          <div className='sheetSource__loadingTabs'>
            <Spinner />
            {SHEET_SOURCE_COPY.loadingTabs}
          </div>
        )}

        {hasTabRow && (
          <div
            className={`sheetSource__tabs ${isListOpen || !tab ? 'sheetSource__tabs--open' : ''}`}
          >
            <div className='sheetSource__tabLabel'>{SHEET_SOURCE_COPY.tabLabel}</div>
            <div className='sheetSource__listTitle'>{SHEET_SOURCE_COPY.pickTab}</div>
            <div
              className='sheetSource__tabList'
              role='group'
              aria-label={SHEET_SOURCE_COPY.tabLabel}
            >
              {tabs.map((item, index) => {
                const isSelected = item.sheetId === tab?.sheetId
                return (
                  <button
                    key={item.sheetId}
                    type='button'
                    ref={isSelected ? selectedTabRef : undefined}
                    className={`sheetSource__tab ${isSelected ? 'sheetSource__tab--selected' : ''} ${
                      index < visible.length ? '' : 'sheetSource__tab--folded'
                    }`}
                    onClick={() => handleTabClick(item)}
                    disabled={isBlocked}
                    aria-pressed={isSelected}
                  >
                    <span className='sheetSource__tabMark' aria-hidden='true'>
                      {isSelected && <CheckIcon />}
                    </span>
                    <span className='sheetSource__tabName'>{item.title}</span>
                  </button>
                )
              })}
              {moreLabel && (
                <button
                  type='button'
                  className='sheetSource__more'
                  onClick={handleShowAllTabs}
                  disabled={isBlocked}
                >
                  {moreLabel}
                  <ChevronIcon aria-hidden='true' />
                </button>
              )}
            </div>
            {rowStatus && <div className='sheetSource__tabStatus'>{rowStatus}</div>}
          </div>
        )}

        {/* 모바일에서 탭을 고른 뒤의 한 줄 */}
        {hasTabRow && tab && !isListOpen && (
          <div className='sheetSource__selectedTab'>
            <span
              className='sheetSource__tabMark sheetSource__tabMark--selected'
              aria-hidden='true'
            >
              <CheckIcon />
            </span>
            <div className='sheetSource__sheetText'>
              <div className='sheetSource__selectedName'>{tab.title}</div>
              {rowStatus && <div className='sheetSource__sheetStatus'>{rowStatus}</div>}
            </div>
            <button
              type='button'
              ref={changeTabRef}
              className='sheetSource__textButton'
              onClick={handleListOpen}
              disabled={isBlocked}
            >
              {SHEET_SOURCE_COPY.changeTabMobile}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className='sheetSource__error'>
          <div className='sheetSource__errorText' role='alert'>
            <AlertIcon className='sheetSource__errorIcon' aria-hidden='true' />
            <span>{error.message}</span>
          </div>
          {RELOADABLE_ERRORS.includes(error.kind) && (
            <button
              type='button'
              className='sheetSource__errorLink'
              onClick={handleReload}
              disabled={isBlocked}
            >
              {SHEET_SOURCE_COPY.reload}
              <ReloadIcon className='sheetSource__reloadIcon' aria-hidden='true' />
            </button>
          )}
          {PERMISSION_ERRORS.includes(error.kind) && (
            <button
              type='button'
              className='sheetSource__errorLink'
              onClick={onGrantPermission}
              disabled={isBlocked}
            >
              {GOOGLE_PERMISSION_LINK}
              <ChevronIcon className='sheetSource__linkChevron' aria-hidden='true' />
            </button>
          )}
        </div>
      )}
    </section>
  )
}
