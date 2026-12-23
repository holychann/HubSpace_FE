// 서비스 관리에서만 쓰는 시간 초과 문구. requestTimeout.js 가 다시 내보낸다.
// 탈퇴 처리는 같은 내용으로 다시 보내면 끝났는지 확인하거나 남은 것부터 이어서 지운다.
export const ADMIN_WITHDRAW_UNKNOWN_MESSAGE =
  '응답이 늦어 탈퇴 처리가 끝났는지 확인하지 못했어요. 잠시 뒤 같은 내용으로 다시 시도해 주세요.'
