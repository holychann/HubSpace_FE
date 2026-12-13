import { EVENT_ERROR_CODES } from '../../userDetailPage/utils/eventDetailReuse.js'

export const getUserFieldPlaceholder = (columnName) => {
  return `${columnName}을(를) 입력해주세요.`
}

export const isGoogleFormsEvent = (eventDetail) => eventDetail?.eventType === 'FORM'

export const getResultSuccessSubtitle = (eventDetail) =>
  isGoogleFormsEvent(eventDetail)
    ? '신청이 정상적으로 완료되었습니다.'
    : '명단에 등록된 정보를 확인했습니다.'

export const formatLookupDocumentTitle = (eventTitle, suffix = '') => {
  const trimmed = typeof eventTitle === 'string' ? eventTitle.trim() : ''
  if (!trimmed) return '허브스페이스'
  return suffix ? `${trimmed} ${suffix} | 허브스페이스` : `${trimmed} | 허브스페이스`
}

// 사용자 조회 결과 처리
export const processUserResult = (userApiResponse, eventDetail) => {
  const { searchColumns } = eventDetail
  const isSuccess = userApiResponse?.isSuccess ?? userApiResponse?.success ?? false
  console.debug('[UserSearch][Process]', {
    isSuccess,
    searchColumns,
    userApiResponse,
  })

  // 조회 실패
  if (!isSuccess) {
    const errorCode = userApiResponse?.error?.errorCode
    if (errorCode === EVENT_ERROR_CODES.CLOSED) {
      return { userResultType: 'eventClosed' }
    }
    if (errorCode === EVENT_ERROR_CODES.NOT_FOUND) {
      return { userResultType: 'eventNotFound' }
    }

    if (isGoogleFormsEvent(eventDetail)) {
      return {
        userResultType: 'notFound',
        userResultTitle: '신청 정보를 찾지 못했어요.',
        userResultMessage: '입력하신 정보가 정확한지 다시 한 번 확인해 주세요.',
      }
    }

    return {
      userResultType: 'notFound',
      userResultTitle: '일치하는 정보가 없습니다.',
      userResultMessage: '입력한 정보에 오타가 있는지 확인하거나,\n운영자에게 문의하세요.',
    }
  }

  // 조회 성공
  const answers = userApiResponse?.data?.answers || {}
  console.debug('[UserSearch][Answers]', answers)

  return {
    userResultType: 'detail',
    userDetailInfo: answers,
  }
}
