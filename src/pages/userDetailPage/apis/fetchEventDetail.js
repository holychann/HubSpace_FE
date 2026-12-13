import { useState, useEffect } from 'react'
import { apiGetPublic } from '../../../utils/ApiUtil'
import {
  classifySummaryError,
  getEventDetailViewState,
  isLoadedForVisit,
  readEventDetailResponse,
} from '../utils/eventDetailReuse'
import { createInFlightLoader, parseSummaryResponse } from '../utils/summaryRequest'

// 같은 이벤트의 /summary 응답을 기다리는 중에 화면이 다시 마운트되면(앞으로→뒤로 이동 등) 새로 요청하지 않고 같은 응답을 나눠 받는다.
// ApiClient 는 같은 요청이 진행 중이면 두 번째 요청을 '중복 요청 차단됨'으로 거부하기 때문이다. 응답이 오면 지워져 다음 요청은 새로 보낸다.
// eventId 는 64비트 숫자라 parseSummaryResponse 로 문자열로 읽는다.
const loadEventDetail = createInFlightLoader((eventId) =>
  apiGetPublic(`/v1/events/${eventId}/summary`, { transformResponse: [parseSummaryResponse] }).then(
    readEventDetailResponse,
  ),
)

// 데이터만 담당
// reusableEventDetail: 결과 화면에서 돌아와 다시 쓸 수 있는 이벤트 정보(getReusableEventDetail 로 확인한 값).
// 있으면 첫 화면부터 그 정보를 보여 주고 /summary 를 부르지 않는다.
// locationKey: 지금 방문의 location.key. 받은 결과는 같은 방문에서만 쓴다.
export const useFetchEventDetail = (eventId, reusableEventDetail = null, locationKey = null) => {
  // 마지막으로 받은 결과. 어느 eventId·방문의 결과인지 함께 둬서, 다른 이벤트나 새 방문에서는 로딩 화면이 보인다.
  const [loaded, setLoaded] = useState(null)
  const hasLoaded = isLoadedForVisit(loaded, eventId, locationKey)
  const canReuse = Boolean(reusableEventDetail)

  // eventID 또는 방문이 바뀔 때마다 실행
  useEffect(() => {
    if (!eventId || hasLoaded || canReuse) return undefined

    let cancelled = false
    loadEventDetail(eventId).then(
      (eventDetail) => {
        if (!cancelled) setLoaded({ eventId, locationKey, eventDetail, error: null, errorStatus: null })
      },
      (err) => {
        if (cancelled) return
        setLoaded({
          eventId,
          locationKey,
          eventDetail: null,
          error: err?.response?.data?.message || err?.message || '조회 페이지를 불러오지 못했습니다',
          errorStatus: classifySummaryError(err),
        })
      },
    )

    // eventId 나 방문이 바뀌거나 화면을 떠나면 늦게 도착한 이전 응답을 버린다
    return () => {
      cancelled = true
    }
  }, [eventId, locationKey, hasLoaded, canReuse])

  return getEventDetailViewState({ eventId, locationKey, loaded, reusableEventDetail })
}
