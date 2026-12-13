import { useState, useEffect, useMemo } from 'react'
import LookupLayout from '../../../components/lookupLayout/LookupLayout'
import './UserResultPage.css'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  formatLookupDocumentTitle,
  getResultSuccessSubtitle,
  isGoogleFormsEvent,
  processUserResult,
} from '../utils/UserFieldConfig'
import { resolveResultContext, saveResultSession } from '../utils/resultSession'

import { fetchUserSearch } from '../apis/fetchUserSearch'
import LoadingSpinner from '../../../components/loadingSpinner/LoadingSpinner'
import UserDetailContent from '../../userDetailPage/component/UserDetailContent'
import { pickEventDetailState } from '../../userDetailPage/utils/eventDetailReuse'
import AnimatedCheck from '../../../components/animatedCheck/AnimatedCheck'
import AlertIcon from '../../../assets/result/result-alert.svg?react'
import EventStatusScreen from '../../../components/eventStatusScreen/EventStatusScreen'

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

  useEffect(() => {
    document.title = formatLookupDocumentTitle(eventDetail?.eventTitle, '조회 결과')
  }, [eventDetail?.eventTitle])

  useEffect(() => {
    if (!isReady) {
      setLoading(false)
      return undefined
    }

    // location.state 로 진입한 경우 새로고침 복구를 위해 같은 탭 sessionStorage 에 동기화한다.
    saveResultSession(eventId, { eventDetail, userSearchData })

    let cancelled = false
    const fetchData = async () => {
      setLoading(true)
      setHasFetchError(false)
      setCanGoBack(false)
      try {
        const userApiResponse = await fetchUserSearch(eventId, userSearchData)
        if (cancelled) return
        const processResult = processUserResult(userApiResponse, eventDetail)
        console.debug('[UserResultPage][ProcessedResult]', processResult)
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
  }, [isReady, eventId, eventDetail, userSearchData, retryCount])

  useEffect(() => {
    if (loading || !userSearchResult) return undefined

    // 조회 버튼의 연속 클릭이 새 화면의 재조회 버튼으로 이어지지 않게 한다.
    const timer = window.setTimeout(() => setCanGoBack(true), 500)
    return () => window.clearTimeout(timer)
  }, [loading, userSearchResult])

  if (context.kind === 'missingEventId') {
    return <EventStatusScreen status='notFound' />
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

  // 네트워크·서버 일시 오류
  if (hasFetchError || !userSearchResult) {
    return <EventStatusScreen status='error' onRetry={() => setRetryCount((count) => count + 1)} />
  }

  // 조회 화면을 열어둔 사이 이벤트가 종료되거나 삭제된 경우 오타 안내 대신 상태 안내 화면을 보여준다.
  if (userSearchResult.userResultType === 'eventClosed') {
    return <EventStatusScreen status='closed' />
  }
  if (userSearchResult.userResultType === 'eventNotFound') {
    return <EventStatusScreen status='notFound' />
  }

  const detailEntries =
    userSearchResult.userResultType === 'detail'
      ? Object.entries(userSearchResult.userDetailInfo || {})
      : []
  const hasDetail = userSearchResult.userResultType === 'detail'
  const showFormSyncNotice = !hasDetail && isGoogleFormsEvent(eventDetail)
  const eventTitle = eventDetail?.eventTitle?.trim() || ''

  return (
    <LookupLayout action={backAction} centerContent={!hasDetail} {...layoutAlignment}>
      <div className={`user-result__container${hasDetail ? '' : ' user-result__container--not-found'}`}>
        {hasDetail ? (
          <>
            {/* 상태 안내 */}
            <div className='user-result__status-card'>
              {eventTitle && <p className='user-result__event-title'>{eventTitle}</p>}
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
              {eventTitle && <p className='user-result__event-title'>{eventTitle}</p>}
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
                  이벤트 개설 후 시간이 지난 경우 최대 1시간까지 걸릴 수 있으니 잠시 후 다시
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
