// 화면의 틀과 '현재 설정', 저장 버튼의 모양과 다크 테마는 파일 상세정보(CsvDetailPage)의 것을 그대로 쓴다.
import '../../csvDetailPage/entry/CsvDetailPage.css'
import './SheetDetailPage.css'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import EventButton from '../../../components/eventButton/EventButton'
import { SHEET_DETAIL_COPY } from '../../../utils/sheetCopy'
import { fetchSheetEventDetail } from '../../csvDetailPage/apis/fetchAdminEventDetail'
import CurrentSettingsSkeleton from '../../csvDetailPage/component/CurrentSettingsSkeleton'
import { getBlockedReason } from '../../csvDetailPage/utils/fileEventEdit'
import SheetEventEditor from '../component/SheetEventEditor'

const LOAD_ERROR_MESSAGE = '페이지 정보를 불러오지 못했습니다.'

// 페이지 ID 가 바뀌면 이름과 고르던 것을 모두 새로 시작한다.
export default function SheetDetailPage() {
  const { id } = useParams()
  return <SheetEventLoader key={id} eventId={id} />
}

// 페이지를 읽는다. 시트로 만든 페이지가 아니면 파일 상세정보로 넘긴다.
function SheetEventLoader({ eventId }) {
  const navigate = useNavigate()
  const [event, setEvent] = useState(null)
  const [loadError, setLoadError] = useState(null)

  useEffect(() => {
    let ignore = false

    fetchSheetEventDetail(eventId)
      .then((nextEvent) => {
        if (!ignore) setEvent(nextEvent)
      })
      .catch((err) => {
        if (!ignore) setLoadError(err?.message || LOAD_ERROR_MESSAGE)
      })

    return () => {
      ignore = true
    }
  }, [eventId])

  const handleRetryLoad = async () => {
    setLoadError(null)
    try {
      setEvent(await fetchSheetEventDetail(eventId))
    } catch (err) {
      setLoadError(err?.message || LOAD_ERROR_MESSAGE)
    }
  }

  const renderStatus = ({ title, message }) => (
    <div className='csvDetail-status' role='alert'>
      <div className='csvDetail-status__title'>{title}</div>
      <div className='csvDetail-status__message'>{message}</div>
      <div className='csvDetail-status__actions'>
        <button
          type='button'
          className='csvDetail-secondaryButton'
          onClick={() => navigate('/dashboard')}
        >
          대시보드로 돌아가기
        </button>
        <EventButton text='다시 시도' onClick={handleRetryLoad} />
      </div>
    </div>
  )

  // 파일 상세정보는 시트로 만든 페이지만 이리로 넘기므로 서로 되돌려 보내지 않는다.
  if (event?.eventType === 'FILE' && event.sheetSpreadsheetId === null) {
    return <Navigate to={`/editcsv/${event.id}`} replace />
  }

  const blockedReason = event ? getBlockedReason(event) : null
  let content
  if (loadError) {
    content = renderStatus({ title: '페이지 정보를 불러오지 못했습니다', message: loadError })
  } else if (!event) {
    content = <CurrentSettingsSkeleton eventType='SHEET' />
  } else if (blockedReason) {
    content = renderStatus({ title: '수정할 수 없는 페이지입니다', message: blockedReason })
  } else {
    content = <SheetEventEditor event={event} onEventChange={setEvent} />
  }

  return (
    <div className='csvDetail sheetDetail'>
      <div className='csvDetail-container'>
        <div className='csvDetail-header'>
          <div className='csvDetail-title'>{SHEET_DETAIL_COPY.pageTitle}</div>
        </div>
        {content}
      </div>
    </div>
  )
}
