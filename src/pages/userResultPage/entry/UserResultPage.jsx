import { useState, useEffect, useMemo } from 'react'
import LookupLayout from '../../../components/lookupLayout/LookupLayout'
import './UserResultPage.css'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  formatResultDocumentTitle,
  getResultStatusScreen,
  getResultSuccessSubtitle,
  getUnavailableStatus,
  isGoogleFormsEvent,
  processUserResult,
} from '../utils/UserFieldConfig'
import {
  clearResultSession,
  createUnavailableResultState,
  resolveResultContext,
  saveResultSession,
} from '../utils/resultSession'

import { fetchUserSearch } from '../apis/fetchUserSearch'
import LoadingSpinner from '../../../components/loadingSpinner/LoadingSpinner'
import UserDetailContent from '../../userDetailPage/component/UserDetailContent'
import { pickEventDetailState } from '../../userDetailPage/utils/eventDetailReuse'
import AnimatedCheck from '../../../components/animatedCheck/AnimatedCheck'
import AlertIcon from '../../../assets/result/result-alert.svg?react'
import EventStatusScreen from '../../../components/eventStatusScreen/EventStatusScreen'

const RESULT_PATH = '/result'

// 사용자 이벤트 신청 조회 결과 페이지
export default function UserResultPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const searchParamsEventId = useSearchParams()[0].get('eventId')

  const context = useMemo(
    () =>
      resolveResultContext({
        searchParamsEventId,
        locationState: location.state,
      }),
    [searchParamsEventId, location.state],
  )
  const isReady = context.kind === 'ready'
  const eventId = isReady ? context.eventId : null
  const eventDetail = isReady ? context.eventDetail : null
  const userSearchData = isReady ? context.userSearchData : null

  const [userSearchResult, setUserSearchResult] = useState(null)
  const [loading, setLoading] = useState(isReady)
  const [hasFetchError, setHasFetchError] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [canGoBack, setCanGoBack] = useState(false)

  useEffect(() => {
    window.scrollTo(0, 0)
    document.querySelector('.gradient-layout')?.scrollTo(0, 0)
  }, [])

  // 조회 결과 대신 보여 줄 상태 안내 화면(종료·없음·일시 오류). 없으면 null.
  const statusScreen = getResultStatusScreen({
    contextKind: context.kind,
    unavailableStatus: context.status,
    loading,
    hasFetchError,
    userSearchResult,
  })

  useEffect(() => {
    document.title = formatResultDocumentTitle(eventDetail?.eventTitle, statusScreen)
  }, [eventDetail?.eventTitle, statusScreen])

  useEffect(() => {
    if (!isReady) {
      setLoading(false)
      return undefined
    }

    const visitKey = location.key
    let cancelled = false
    const fetchData = async () => {
      setLoading(true)
      setHasFetchError(false)
      setCanGoBack(false)
      try {
        const userApiResponse = await fetchUserSearch(eventId, userSearchData)
        const processResult = processUserResult(userApiResponse, eventDetail)
        const unavailableStatus = getUnavailableStatus(processResult)
        // 종료·삭제가 확정된 이벤트는 다시 조회할 수 없으므로 입력값(개인정보)이 든 세션 기록을 지운다.
        // 응답을 기다리다 화면을 떠났어도 기록은 남으므로 cancelled 여부와 관계없이 지운다.
        if (unavailableStatus) clearResultSession(eventId)
        if (cancelled) return
        console.debug('[UserResultPage][ProcessedResult]', processResult)

        if (!unavailableStatus) {
          // 조회할 수 있는 이벤트의 입력값만, 새로고침·웹뷰 state 유실 때 복구할 수 있도록 같은 탭 sessionStorage 에 둔다.
          saveResultSession(eventId, { eventDetail, userSearchData })
        } else if (
          window.location.pathname === RESULT_PATH &&
          new URLSearchParams(window.location.search).get('eventId')?.trim() === String(eventId) &&
          (!window.history.state?.key || window.history.state.key === visitKey)
        ) {
          // 이 기록의 location.state 에도 입력값이 남아 있으므로 확정 상태만 남기고 비운다.
          // 그래야 새로고침해도 입력값을 다시 저장하거나 종료된 이벤트로 다시 보내지 않는다.
          // 뒤로 가기·다른 이벤트 전환 직후처럼 주소나 방문 기록이 이미 바뀌었으면 그 기록을 덮어쓰지 않는다.
          const searchParams = new URLSearchParams({ eventId: String(eventId) })
          navigate(`${RESULT_PATH}?${searchParams.toString()}`, {
            replace: true,
            state: createUnavailableResultState(eventId, unavailableStatus),
          })
        }
        setUserSearchResult(processResult)
      } catch (err) {
        if (cancelled) return
        console.error('[UserResultPage][FetchError]', err)
        setUserSearchResult(null)
        setHasFetchError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()
    return () => {
      cancelled = true
    }
  }, [isReady, eventId, eventDetail, userSearchData, retryCount, navigate, location.key])

  useEffect(() => {
    if (loading || !userSearchResult) return undefined

    // 조회 버튼의 연속 클릭이 새 화면의 재조회 버튼으로 이어지지 않게 한다.
    const timer = window.setTimeout(() => setCanGoBack(true), 500)
    return () => window.clearTimeout(timer)
  }, [loading, userSearchResult])

  // 이벤트 ID 없는 진입, 네트워크·서버 일시 오류,
  // 조회 화면을 열어둔 사이 이벤트가 종료되거나 삭제된 경우 오타 안내 대신 상태 안내 화면을 보여준다.
  if (statusScreen) {
    return <EventStatusScreen status={statusScreen} onRetry={() => setRetryCount((count) => count + 1)} />
  }

  if (context.kind === 'needsInput') {
    const searchParams = new URLSearchParams({ eventId: String(context.eventId) })
    return <Navigate to={`/search?${searchParams.toString()}`} replace />
  }

  // 돌아가기 버튼 클릭 시 실행 — 새로고침 후에도 안전하게 해당 이벤트 조회 화면으로 이동한다.
  const handleGoBack = () => {
    if (loading || !canGoBack) return

    const searchParams = new URLSearchParams({ eventId: String(eventId) })
    navigate(`/search?${searchParams.toString()}`, {
      replace: true,
      state: { userSearchData, ...pickEventDetailState(location.state) },
    })
  }

  const backAction = (
    <button
      type='button'
      onClick={handleGoBack}
      disabled={loading || !canGoBack}
      className='user-result__backButton'
    >
      다시 조회하기
    </button>
  )

  const layoutAlignment = eventDetail
    ? { reference: <UserDetailContent eventDetail={eventDetail} measurement /> }
    : {}

  // 로딩 중
  if (loading) {
    return (
      <LookupLayout {...layoutAlignment}>
        <div className='user-result__container'>
          <div className='user-result__loading'>
            <LoadingSpinner
              className='user-result__loadingSpinner'
              size={48}
              // 다크 테마에서는 GradientLayout 이 색을 바꾼다.
              color='var(--lookup-spinner-color, var(--color-text))'
            />
            <p className='user-result__loadingText'>조회 중입니다...</p>
          </div>
        </div>
      </LookupLayout>
    )
  }

  const detailEntries =
    userSearchResult.userResultType === 'detail'
      ? Object.entries(userSearchResult.userDetailInfo || {})
      : []
  const hasDetail = userSearchResult.userResultType === 'detail'
  const showFormSyncNotice = !hasDetail && isGoogleFormsEvent(eventDetail)
  // '방금 신청하셨나요?' 카드가 있으면 본문이 조회 성공 화면만큼 길다. 가운데 정렬의 큰 위아래 여백까지 두면
  // '다시 조회하기' 버튼이 카드 높이만큼 더 내려가므로, 성공 화면과 같은 위 기준과 간격을 쓴다.
  const centerContent = !hasDetail && !showFormSyncNotice

  return (
    <LookupLayout action={backAction} centerContent={centerContent} {...layoutAlignment}>
      <div className={`user-result__container${hasDetail ? '' : ' user-result__container--not-found'}`}>
        {hasDetail ? (
          <>
            {/* 상태 안내 */}
            <div className='user-result__status-card'>
              <div className='result__status-icon result__status-icon--ok'>
                <AnimatedCheck />
              </div>
              <h2 className='user-result__status-title'>확인되었습니다.</h2>
              <p className='user-result__status-subtitle'>{getResultSuccessSubtitle(eventDetail)}</p>
            </div>

            {/* 정보 카드 */}
            <div className='user-result__info-card'>
              {detailEntries.map(([columnName, value]) => (
                <div key={columnName} className='user-result__info-row'>
                  <span className='user-result__info-label'>{columnName}</span>
                  <span className='user-result__info-value'>{value}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          /* 조회 실패 안내 */
          <>
            <div className='user-result__status-card'>
              <div className='result__status-icon result__status-icon--no'>
                <AlertIcon />
              </div>
              <h2 className='user-result__status-title'>{userSearchResult.userResultTitle}</h2>
              <p className='user-result__status-subtitle'>{userSearchResult.userResultMessage}</p>
            </div>

            {showFormSyncNotice && (
              <aside className='user-result__sync-notice' role='note'>
                <p className='user-result__sync-notice-title'>방금 신청하셨나요?</p>
                <p className='user-result__sync-notice-body'>
                  Google Form 응답은 반영까지 시간이 걸릴 수 있어요. 보통 1~2분 내에 반영되며,
                  조회 페이지 개설 후 시간이 지난 경우 최대 1시간까지 걸릴 수 있으니 잠시 후 다시
                  조회해 주세요.
                </p>
              </aside>
            )}
          </>
        )}
      </div>
    </LookupLayout>
  )
}
