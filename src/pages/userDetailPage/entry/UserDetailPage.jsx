import './UserDetailPage.css'
import GradientLayout from '../../../components/gradientLayout/GradientLayout'
import EventStatusScreen from '../../../components/eventStatusScreen/EventStatusScreen'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useFetchEventDetail } from '../apis/fetchEventDetail'
import LoadingSpinner from '../../../components/loadingSpinner/LoadingSpinner'
import LookupLayout from '../../../components/lookupLayout/LookupLayout'
import UserDetailContent from '../component/UserDetailContent'
import { createEventDetailState, getReusableEventDetail } from '../utils/eventDetailReuse'
import {
  formatLookupDocumentTitle,
  getUserFieldPlaceholder,
} from '../../userResultPage/utils/UserFieldConfig'
import { saveResultSession } from '../../userResultPage/utils/resultSession'

// 사용자 이벤트 신청 조회 페이지
export default function UserDetailPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const eventId = useSearchParams()[0].get('eventId')

  // api로 이벤트 정보 조회. 결과 화면에서 같은 페이지 로드 안에 돌아왔으면 기록에 남긴 정보를 그대로 쓴다.
  const reusableEventDetail = getReusableEventDetail(location.state, eventId)
  const { eventDetail, loading, error, errorStatus } = useFetchEventDetail(
    eventId,
    reusableEventDetail,
    location.key,
  )

  useEffect(() => {
    document.title = formatLookupDocumentTitle(eventDetail?.eventTitle)
  }, [eventDetail?.eventTitle])

  if (loading) {
    return <UserDetailLoading />
  }

  if (errorStatus || error) {
    return (
      <EventStatusScreen
        status={errorStatus || 'error'}
        onRetry={() => window.location.reload()}
      />
    )
  }

  if (!eventDetail) {
    return <EventStatusScreen status='notFound' />
  }

  return (
    <UserDetailForm
      // 다른 이벤트로 바뀌면 이전 이벤트의 입력값을 남기지 않는다
      key={eventId}
      eventDetail={eventDetail}
      eventId={eventId}
      navigate={navigate}
      restoredUserSearchData={location.state?.userSearchData}
    />
  )
}

// 로딩 화면: 응답이 늦어져도 멈춘 것처럼 보이지 않게 3초마다 문구를 번갈아 보여준다
function UserDetailLoading() {
  const [showDetailText, setShowDetailText] = useState(false)

  useEffect(() => {
    const timer = setInterval(() => setShowDetailText((prev) => !prev), 3000)
    return () => clearInterval(timer)
  }, [])

  return (
    <GradientLayout className='user-detail__loadingLayout'>
      <div className='user-detail__container'>
        <div className='user-detail__loading'>
          <LoadingSpinner
            className='user-detail__loadingSpinner'
            size={48}
            // 다크 테마에서는 GradientLayout 이 색을 바꾼다.
            color='var(--lookup-spinner-color, var(--color-text))'
          />
          <p className='user-detail__loadingText'>
            {showDetailText ? '조회 페이지를 불러오고 있어요' : '잠시만 기다려주세요'}
            <span className='user-detail__loadingDots' aria-hidden='true'>
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </p>
        </div>
      </div>
    </GradientLayout>
  )
}

function UserDetailForm({ eventDetail, eventId, navigate, restoredUserSearchData }) {
  const isNavigatingRef = useRef(false)
  const [userFormData, setUserFormData] = useState(() => {
    const initialFormData = {}
    eventDetail.searchColumns.forEach((columnName) => {
      const restoredValue = restoredUserSearchData?.[columnName]
      initialFormData[columnName] = typeof restoredValue === 'string' ? restoredValue : ''
    })
    return initialFormData
  })

  // input 값 변경 시 실행 함수
  const handlerUserInput = (e) => {
    const { name, value } = e.target
    setUserFormData((prev) => ({
      ...prev, // 기존 값 유지
      [name]: value, // name에 해당하는 key 업데이트
    }))
  }

  // 조회 버튼 클릭 (form 제출)
  const handleSearch = (e) => {
    e.preventDefault()
    if (isNavigatingRef.current) return

    // 비어 있는 첫 항목을 토스트로 알리고 그 입력칸으로 이동
    const emptyColumn = eventDetail.searchColumns.find((columnName) => !userFormData[columnName].trim())
    if (emptyColumn) {
      toast.error(getUserFieldPlaceholder(emptyColumn))
      e.currentTarget.elements.namedItem(emptyColumn)?.focus()
      return
    }

    isNavigatingRef.current = true
    document.activeElement?.blur()

    // 결과 화면에서 '다시 조회하기'나 뒤로 가기로 돌아왔을 때 입력값이 남아 있도록 현재 기록에 저장한다.
    // 이벤트 정보도 함께 남겨, 돌아왔을 때 /summary 를 다시 부르지 않는다(새로고침한 뒤에는 다시 부른다).
    const eventDetailState = createEventDetailState(eventId, eventDetail)
    const searchParams = new URLSearchParams({ eventId: String(eventId) })
    navigate(`/search?${searchParams.toString()}`, {
      replace: true,
      state: { userSearchData: userFormData, ...eventDetailState },
    })

    // 결과 화면 새로고침·웹뷰 state 유실 시 복구할 수 있도록 같은 탭 sessionStorage 에만 보관한다(URL 에는 eventId 만 둔다).
    saveResultSession(eventId, { eventDetail, userSearchData: userFormData })

    // result 페이지로 이동
    // userSearchData -> 사용자가 입력한 값
    navigate(`/result?${searchParams.toString()}`, {
      state: { eventId, userSearchData: userFormData, ...eventDetailState },
    })
  }

  return (
    <LookupLayout
      action={
        <button type='submit' form='user-detail-form' className='user-detail__submitButton'>
          조회하기
        </button>
      }
    >
      <UserDetailContent
        eventDetail={eventDetail}
        values={userFormData}
        onChange={handlerUserInput}
        onSubmit={handleSearch}
      />
    </LookupLayout>
  )
}
