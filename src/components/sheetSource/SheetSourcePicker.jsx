import './SheetSourcePicker.css'
import './GooglePicker.css'
import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import AlertIcon from '../../assets/button/button-alert.svg?react'
import CheckIcon from '../../assets/create/create-check.svg?react'
import ChevronIcon from '../../assets/create/create-chevron.svg?react'
import googleSheetIcon from '../../assets/create/create-google-sheet.png'
import ReloadIcon from '../../assets/create/create-reload.svg?react'
import { pickSpreadsheet } from '../../utils/googlePicker'
import { GOOGLE_PERMISSION_LINK, SHEET_SOURCE_COPY } from '../../utils/sheetCopy'
import { readSheetRows, readSheetTabs, requestPickerToken } from '../../utils/sheetRequests'
import {
  EMPTY_SHEET_SOURCE,
  getOnlyTab,
  getVisibleTabs,
  leaveMissingTab,
  toSheetPickError,
} from '../../utils/sheetSource'

// notice 가 까닭을 알리는 오류. 같은 말을 두 번 하지 않게 아래에 따로 적지 않는다.
const NOTICED_ERRORS = ['notFound', 'tabMissing']
// 다시 읽어 볼 수 있는 오류. 나머지는 다른 시트를 고르거나 권한을 허용해야 풀린다.
const RELOADABLE_ERRORS = ['content', 'tooLarge', 'retry', 'tabMissing', 'noVisibleTabs']
const PERMISSION_ERRORS = ['permission', 'reconnect']

const Spinner = () => <span className='sheetSource__spinner' aria-hidden='true' />

/**
 * 구글 시트와 탭을 고르고 명단을 읽는 칸. 시트로 만들기와 상세정보의 '다시 고르기'가 함께 쓴다.
 * 읽은 것은 모두 value 에 담겨 있어 value 만으로 그린다.
 * @param {typeof EMPTY_SHEET_SOURCE} value 고른 시트, 탭, 명단과 읽는 상태
 * @param {(update: (prev) => object) => void} onChange useState 의 set 함수처럼 앞 값을 받는 함수를 넘긴다.
 *   늦게 온 답이 그사이 바뀐 값을 덮지 않게 한다
 * @param {() => void} onReloadTabs 탭 목록을 읽지 못해 '다시 읽기'를 눌렀을 때. 지금 연결된 탭까지 다시 고를 화면만 넘긴다
 * @param {React.ReactNode} headingAction 제목 줄의 오른쪽 끝에 둘 것
 * @param {React.ReactNode} notice 시트 이름 아래에 둘 안내. 연결된 시트나 탭을 쓸 수 없어 다시 골라야 하는 까닭이다
 * @param {boolean} isLeaveConfirmOpen 화면을 떠날지 묻는 창이 떠 있는지. 구글 파일 선택 창이 그 창을 가리므로 닫는다
 * @param {() => void} onGrantPermission 'Google 권한 허용하기'를 눌렀을 때. 입력값을 두고 구글로 가는 일은 화면이 한다
 */
export default function SheetSourcePicker({
  value,
  onChange,
  onGrantPermission,
  onReloadTabs,
  headingAction = null,
  notice = null,
  isLeaveConfirmOpen = false,
  disabled = false,
}) {
  const { spreadsheetId, spreadsheetName, tabs, tab, dataset, status, isPicking, error } = value
  // 모바일에서만 쓰는 상태다. 탭을 고르면 목록이 접히고, 탭이 많으면 앞의 몇 개만 보인다.
  const [isListOpen, setIsListOpen] = useState(false)
  const [showsAllTabs, setShowsAllTabs] = useState(false)
  const titleId = useId()

  // 마지막으로 부탁한 읽기의 답만 쓴다.
  const requestRef = useRef(0)
  // 화면을 떠나면 취소되는 신호. 늦게 온 답을 버린다.
  const leaveSignalRef = useRef(null)
  // 고를 때마다 새로 만든다. 취소하면 구글 파일 선택 창만 닫고, 읽던 탭과 명단은 그대로 둔다.
  const pickControllerRef = useRef(null)
  const pickButtonRef = useRef(null)
  const changeTabRef = useRef(null)
  const selectedTabRef = useRef(null)
  const wasPickingRef = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    leaveSignalRef.current = controller.signal
    return () => {
      controller.abort()
      pickControllerRef.current?.abort()
    }
  }, [])

  // 버튼은 창이 닫히기를 기다리지 않고 바로 켠다. 토큰을 기다리던 중이면 답이 와도 창을 열지 않는다.
  useEffect(() => {
    if (!isLeaveConfirmOpen || !isPicking) return
    pickControllerRef.current?.abort()
    onChange((prev) => ({ ...prev, isPicking: false }))
  }, [isLeaveConfirmOpen, isPicking, onChange])

  // 막아 둔 동안 버튼이 포커스를 잃는다. 선택 창을 닫으면 누르던 자리로 돌려준다. 떠날지 묻는 창이 떠 있으면 그 창이 닫힌 뒤에 한다.
  useEffect(() => {
    if (isLeaveConfirmOpen) return
    if (wasPickingRef.current && !isPicking && document.activeElement === document.body) {
      pickButtonRef.current?.focus()
    }
    wasPickingRef.current = isPicking
  }, [isPicking, isLeaveConfirmOpen])

  const update = (patch) => onChange((prev) => ({ ...prev, ...patch }))

  const startRequest = () => {
    requestRef.current += 1
    const requestId = requestRef.current
    return () => !leaveSignalRef.current.aborted && requestRef.current === requestId
  }

  const readRows = async (id, nextTab) => {
    const isCurrent = startRequest()
    update({ tab: nextTab, dataset: null, error: null, status: 'rows' })

    const { dataset: nextDataset, error: readError } = await readSheetRows(id, nextTab)
    if (!isCurrent()) return
    onChange((prev) => ({
      ...(readError?.kind === 'tabMissing' ? leaveMissingTab(prev) : prev),
      status: 'idle',
      dataset: nextDataset,
      error: readError,
    }))
  }

  const readTabs = async (sheet) => {
    const isCurrent = startRequest()
    setIsListOpen(false)
    setShowsAllTabs(false)
    // 앞 시트의 탭, 명단, 오류를 남기지 않는다.
    update({ ...EMPTY_SHEET_SOURCE, ...sheet, status: 'tabs' })

    const { tabs: nextTabs, error: readError } = await readSheetTabs(sheet.spreadsheetId)
    if (!isCurrent()) return
    update({ tabs: nextTabs, status: 'idle', ...(readError && { error: readError }) })
    const onlyTab = getOnlyTab(nextTabs)
    if (onlyTab) readRows(sheet.spreadsheetId, onlyTab)
  }

  const handlePick = async () => {
    const controller = new AbortController()
    pickControllerRef.current = controller
    update({ isPicking: true, error: error?.kind === 'picker' ? null : error })

    let sheet = null
    let pickError = null
    try {
      const access = await requestPickerToken()
      sheet = await pickSpreadsheet(access, controller.signal)
    } catch (err) {
      pickError = toSheetPickError(err)
    }
    if (controller.signal.aborted) return

    if (sheet) readTabs({ spreadsheetId: sheet.id, spreadsheetName: sheet.name })
    else update({ isPicking: false, ...(pickError && { error: pickError }) })
  }

  const handleReload = () => {
    if (tab) readRows(spreadsheetId, tab)
    else if (onReloadTabs) onReloadTabs()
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

  const isNoticed = notice !== null && NOTICED_ERRORS.includes(error?.kind)
  const shownError = isNoticed ? null : error
  // 연결된 시트를 열 수 없어 이름만 남았다.
  const isSheetLost = isNoticed && error.kind === 'notFound'
  const needsSheet = !spreadsheetId || isSheetLost

  // 시트를 처음 고르는 화면은 이 칸이 마지막이고 '시트 선택' 버튼이 할 일을 알리므로 따로 적지 않는다.
  let step = null
  if (isSheetLost) step = SHEET_SOURCE_COPY.pickSheetFirst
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
          <div className={`sheetSource__step ${needsSheet ? '' : 'sheetSource__step--tab'}`}>
            {step}
          </div>
        )}
        {headingAction}
      </div>

      <div
        className={`sheetSource__box ${shownError && !dataset ? 'sheetSource__box--error' : ''}`}
      >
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
            className={needsSheet ? 'sheetSource__pick' : 'sheetSource__change'}
            onClick={handlePick}
            disabled={isBlocked}
            aria-label={needsSheet ? undefined : SHEET_SOURCE_COPY.changeSheet}
          >
            {needsSheet ? (
              SHEET_SOURCE_COPY.pickSheet
            ) : (
              <>
                <span className='sheetSource__wideOnly'>{SHEET_SOURCE_COPY.changeSheet}</span>
                <span className='sheetSource__narrowOnly'>
                  {SHEET_SOURCE_COPY.changeSheetMobile}
                </span>
              </>
            )}
          </button>
        </div>

        {notice}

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

      {shownError && (
        <div className='sheetSource__error'>
          <div className='sheetSource__errorText' role='alert'>
            <AlertIcon className='sheetSource__errorIcon' aria-hidden='true' />
            <span>{shownError.message}</span>
          </div>
          {RELOADABLE_ERRORS.includes(shownError.kind) && (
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
          {PERMISSION_ERRORS.includes(shownError.kind) && (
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
