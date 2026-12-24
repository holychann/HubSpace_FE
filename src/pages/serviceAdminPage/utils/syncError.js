// 구글 폼 동기화가 멈춘 이유(API 계약 8.1절의 SyncErrorCode)의 문구. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// reason·hint  동기화 이상 목록의 두 줄
// shortLabel   작업 기록과 토스트에서 '실패' 뒤에 붙는 짧은 문구
// banner       상세의 안내. more 는 넓은 화면에서만 이어 붙인다(모바일 시안 819:5665)
const RETRY_NOW = '지금 바로 다시 시도해 볼 수 있어요.'
const SAME_FAILURE = '그 전에는 지금 동기화해도 같은 이유로 실패해요.'

const SYNC_ERRORS = new Map(
  Object.entries({
    GOOGLE_PERMISSION: {
      reason: '구글 권한이 해제됐어요',
      hint: '회원이 권한을 다시 허용해야 해요',
      shortLabel: '구글 권한 해제',
      banner: {
        title: '구글 권한이 해제돼 응답을 가져오지 못하고 있어요',
        hint: '회원이 권한을 다시 허용해야 해요.',
        more: SAME_FAILURE,
      },
    },
    FORM_NOT_FOUND: {
      reason: '구글 폼이 삭제됐어요',
      hint: '영구 삭제된 폼은 되살릴 수 없어요',
      shortLabel: '구글 폼 삭제',
      banner: {
        title: '구글 폼이 삭제돼 응답을 가져오지 못하고 있어요',
        hint: '영구 삭제된 폼은 되살릴 수 없어 새 응답을 더 가져올 수 없어요.',
        more: '이미 가져온 응답은 계속 조회할 수 있고, 필요 없으면 강제 종료해 주세요.',
      },
    },
    GOOGLE_UNAVAILABLE: {
      reason: '구글 서버가 응답하지 않아요',
      hint: '자동으로 다시 시도하고 있어요',
      shortLabel: '구글 서버 응답 없음',
      banner: {
        title: '구글 서버가 응답하지 않아 응답을 가져오지 못하고 있어요',
        hint: '자동으로 다시 시도하고 있어요.',
        more: RETRY_NOW,
      },
    },
    INTERNAL: {
      reason: '응답을 저장하지 못했어요',
      hint: '자동으로 다시 시도하고 있어요',
      shortLabel: '응답 저장 실패',
      banner: {
        title: '응답을 저장하지 못하고 있어요',
        hint: '자동으로 다시 시도하고 있어요.',
        more: RETRY_NOW,
      },
    },
  }),
)

// 서버가 뒤에 새 종류를 더해도 이유 자리가 비지 않게 한다. 짧은 문구는 지어낼 수 없어 null 이다.
const UNKNOWN_SYNC_ERROR = {
  reason: '동기화에 실패했어요',
  hint: '잠시 후 다시 시도해 주세요',
  shortLabel: null,
  banner: {
    title: '응답을 가져오지 못하고 있어요',
    hint: '자동으로 다시 시도하고 있어요.',
    more: null,
  },
}

const getSyncError = (errorCode) => SYNC_ERRORS.get(errorCode) ?? UNKNOWN_SYNC_ERROR

export const getSyncErrorReason = (errorCode) => {
  const { reason, hint } = getSyncError(errorCode)
  return { reason, hint }
}

export const getSyncErrorShortLabel = (errorCode) => getSyncError(errorCode).shortLabel

export const getSyncErrorBanner = (errorCode) => getSyncError(errorCode).banner
