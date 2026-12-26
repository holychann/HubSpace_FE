import { EVENT_ERROR_CODES } from '../../userDetailPage/utils/eventDetailReuse.js'

const OPENING_BRACKETS = { ')': '(', ']': '[' }

// 끝에 붙은 괄호 설명을 건너뛴 마지막 글자. 여는 짝이 없는 괄호로 끝나면 빈 문자열을 돌려준다.
// 항목 이름이 길어도 느려지지 않게 끝에서 앞으로 한 번만 훑는다.
const getLastCharBeforeNotes = (text) => {
  const pendingOpenings = []
  for (let i = text.length - 1; i >= 0; i -= 1) {
    const char = text[i]
    if (OPENING_BRACKETS[char]) {
      pendingOpenings.push(OPENING_BRACKETS[char])
    } else if (pendingOpenings.length > 0) {
      if (char === pendingOpenings.at(-1)) pendingOpenings.pop()
    } else if (char.trim()) {
      return char
    }
  }
  return ''
}

// 항목 이름 뒤에 붙일 조사. 괄호 설명은 읽지 않는 말이라 괄호 앞 글자의 받침을 본다.
// 영문·숫자·기호로 끝나면 읽는 법을 알 수 없어 '을(를)'로 둔다.
const getObjectParticle = (name) => {
  // NFKC: 자모가 풀린 한글을 완성형으로, 전각 괄호를 반각으로 맞춘다.
  const lastChar = getLastCharBeforeNotes(name.normalize('NFKC'))
  if (!/[가-힣]/.test(lastChar)) return '을(를)'
  return (lastChar.charCodeAt(0) - 0xac00) % 28 === 0 ? '를' : '을'
}

// 입력칸 placeholder 와 미입력 토스트가 함께 쓰는 문구
export const getUserFieldPlaceholder = (columnName) => {
  const name = String(columnName ?? '').trim()
  return `${name}${getObjectParticle(name)} 입력해주세요.`
}

export const isGoogleFormsEvent = (eventDetail) => eventDetail?.eventType === 'FORM'

// 조회 화면 제목 아래 안내 문구. 무엇을 입력하고 무엇을 확인하는지를 한 줄로 알려 준다.
// 파일 페이지는 선발 결과뿐 아니라 안내·입금 확인 명단에도 쓰여 '결과'라고 하지 않는다.
export const getLookupDescription = (eventDetail) =>
  isGoogleFormsEvent(eventDetail)
    ? '신청할 때 입력한 정보로 접수 여부를 확인하세요.'
    : '본인 정보를 입력해 등록된 내용을 확인하세요.'

export const getResultSuccessSubtitle = (eventDetail) =>
  isGoogleFormsEvent(eventDetail)
    ? '신청이 정상적으로 완료되었습니다.'
    : '명단에 등록된 정보를 확인했습니다.'

export const formatLookupDocumentTitle = (eventTitle, suffix = '') => {
  const trimmed = typeof eventTitle === 'string' ? eventTitle.trim() : ''
  if (!trimmed) return 'ListToFind'
  return suffix ? `${trimmed} ${suffix} - ListToFind` : `${trimmed} - ListToFind`
}

// 이벤트가 종료·삭제로 확정되어 더는 조회할 수 없는 결과면 그 상태('closed' | 'notFound')를, 아니면 null 을 돌려준다.
// 일시 오류·일반 미조회·조회 성공은 다시 시도하거나 새로고침으로 복구할 수 있어 해당하지 않는다.
export const getUnavailableStatus = (userSearchResult) => {
  if (userSearchResult?.userResultType === 'eventClosed') return 'closed'
  if (userSearchResult?.userResultType === 'eventNotFound') return 'notFound'
  return null
}

// 결과 화면이 조회 결과 대신 보여 줄 상태 안내 화면('closed' | 'notFound' | 'maintenance' | 'error'). 없으면 null.
// 화면 분기와 탭 제목이 같은 값을 쓰도록 한곳에서 정한다.
// unavailableStatus: 종료·삭제가 이미 확정된 기록(contextKind 'unavailable')의 상태. 다시 조회하지 않고 그대로 보여 준다.
// fetchError: 조회 요청이 실패한 이유('maintenance' | 'error'). 실패하지 않았으면 null.
export const getResultStatusScreen = ({ contextKind, unavailableStatus, loading, fetchError, userSearchResult }) => {
  if (contextKind === 'missingEventId') return 'notFound'
  if (contextKind === 'unavailable') return unavailableStatus === 'closed' ? 'closed' : 'notFound'
  if (contextKind !== 'ready' || loading) return null
  if (fetchError || !userSearchResult) return fetchError ?? 'error'
  return getUnavailableStatus(userSearchResult)
}

// 결과 화면 탭 제목. 상태 안내 화면에서는 조회 화면(/search)의 상태 안내 화면처럼 이벤트 제목 없이 서비스 이름만 둔다.
export const formatResultDocumentTitle = (eventTitle, statusScreen) =>
  statusScreen ? formatLookupDocumentTitle(null) : formatLookupDocumentTitle(eventTitle, '조회 결과')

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
        userResultMessage: '입력하신 정보가 정확한지 다시 한번 확인해 주세요.',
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
