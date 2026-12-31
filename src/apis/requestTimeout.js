// 요청 응답 제한 시간과 시간 초과 문구. 브라우저 전역에 기대지 않아 node --test 로 검사한다.
// 제한이 없으면 연결이 조용히 멈췄을 때 요청이 끝나지 않고, 같은 요청이 중복 요청 차단에 걸려 새로고침 전까지 다시 시도할 수 없다.

// 일반 요청. 작업 오버레이의 '늦어지고 있어요' 안내(workOverlayStore.js 의 15초)보다 뒤에 끝나게 한다.
export const DEFAULT_TIMEOUT_MS = 20 * 1000

// 공개 조회(/search). 큰 명단을 처음 읽을 때 백엔드가 단계마다 30초(load-wait-timeout)까지 기다린다.
// 다시 보내도 되는 읽기라 Nginx 제한(60초)까지 기다리지 않는다.
export const SEARCH_TIMEOUT_MS = 35 * 1000

// 백엔드 Nginx 의 proxy_read_timeout(60초)보다 조금 길게 둔 값. 새로 만들거나 바꾸는 긴 작업은 서버보다 먼저 끊지 않는다.
// 먼저 끊으면 서버에서는 성공했는데 다시 시도해 Google Form 이나 조회 페이지가 두 개 생길 수 있다.
const SERVER_LIMIT_TIMEOUT_MS = 65 * 1000

// Google Form 생성(/form). 백엔드가 Google 토큰·Drive·Forms API 를 차례로 부른다.
export const FORM_CREATE_TIMEOUT_MS = SERVER_LIMIT_TIMEOUT_MS

// 서비스 관리의 탈퇴 처리. 명단·응답까지 차례로 지우고, Nginx 가 끊어도 서버는 하던 일을 계속한다.
export const ADMIN_WITHDRAW_TIMEOUT_MS = SERVER_LIMIT_TIMEOUT_MS

// 서비스 관리의 지금 동기화. 요청 안에서 구글의 응답을 모두 가져와 저장하고, Nginx 가 끊어도 서버는 하던 일을 계속한다.
export const ADMIN_SYNC_TIMEOUT_MS = SERVER_LIMIT_TIMEOUT_MS

// 시트 읽기(선택 창 토큰, 탭 목록, 탭의 내용). 백엔드가 구글의 답을 20초까지 기다리므로, 그 결과를 받을 수 있게 조금 더 기다린다.
// 다시 보내도 되는 읽기라 Nginx 제한(60초)까지 기다리지 않는다.
export const SHEET_READ_TIMEOUT_MS = 30 * 1000

// 시트로 만들기, 시트 내용 반영, 시트 다시 고르기. 시트를 읽어 명단을 통째로 저장하고, Nginx 가 끊어도 서버는 하던 일을 계속한다.
export const SHEET_WRITE_TIMEOUT_MS = SERVER_LIMIT_TIMEOUT_MS

// 파일을 보내는 시간을 셈할 때 쓰는 느린 업로드 속도. 1Mbps = 1ms 에 125바이트.
const SLOW_UPLOAD_BYTES_PER_MS = 125

// 파일 업로드(생성·명단 교체). 브라우저의 제한 시간에는 파일을 보내는 시간도 들어가지만 Nginx 의 60초는 다 받은 뒤부터 센다.
// 큰 파일을 느린 회선으로 올릴 때 보내는 도중에 끊기지 않도록 파일 크기만큼 더한다.
export const getUploadTimeoutMs = (fileSize) =>
  SERVER_LIMIT_TIMEOUT_MS + Math.ceil((fileSize || 0) / SLOW_UPLOAD_BYTES_PER_MS)

// axios 기본 문구(timeout of 20000ms exceeded)가 화면에 그대로 나오지 않게 timeoutErrorMessage 로 넘긴다.
export const TIMEOUT_MESSAGE = '서버 응답이 늦어지고 있습니다. 잠시 후 다시 시도해주세요.'
// 서버에서는 만들어졌거나 바뀌었을 수 있으므로 바로 다시 시도하게 하지 않는다.
export const CREATE_TIMEOUT_MESSAGE =
  '응답이 늦어 생성 여부를 확인하지 못했습니다. 대시보드에서 확인해주세요.'
export const REPLACE_TIMEOUT_MESSAGE =
  '응답이 늦어 파일 변경 여부를 확인하지 못했습니다. 최신 정보를 불러와 현재 설정을 확인해 주세요.'
// 보낼 때 이미 오프라인이어서 서버에 닿지 않은 요청(isOfflineError)에 쓴다.
export const OFFLINE_MESSAGE =
  '인터넷에 연결되어 있지 않습니다. 연결을 확인한 뒤 다시 시도해주세요.'
// 그 밖에 응답 없이 끝난 요청(네트워크 오류)에 쓴다. 서버에서는 끝났을 수 있어 실패했다고 적지 않는다.
export const NO_RESPONSE_MESSAGE =
  '서버 응답을 받지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해주세요.'

// 관리 화면의 문구라 파일을 나눠 둔다. 여기에 바로 적으면 모든 방문자가 받는 주 묶음에 들어간다.
export { ADMIN_SYNC_UNKNOWN_MESSAGE, ADMIN_WITHDRAW_UNKNOWN_MESSAGE } from './adminTimeoutMessage.js'

// 응답 없이 제한 시간이 지나 끝난 요청인지 본다. 서버가 응답한 오류(4xx·5xx)와 네트워크 오류는 아니다.
export const isTimeoutError = (error) =>
  !error?.response && (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT')

// 보낼 때 오프라인이었던 요청이 이 시간 안에 실패했을 때만 서버에 닿지 않은 것으로 본다.
// 실제로 오프라인이면 파일 크기와 관계없이 곧바로 실패한다. Chrome 에서 23.6MB 명단을 올려 재니 CPU 를 6배 느리게 해도 8ms 를 넘지 않았다.
// 브라우저가 연결 상태를 잘못 알렸으면 서버가 일을 끝낸 뒤 응답만 잃을 수 있다. Nginx 가 60초에 끊은 504 도 CORS 헤더가 없어 네트워크 오류로 보인다.
export const OFFLINE_FAILURE_LIMIT_MS = 1000

// 보낼 때 이미 오프라인이어서 서버에 닿지 않은 요청인지 본다.
// 보낼 때의 연결 상태(_sentOffline)와 실패하기까지 걸린 시간(_failedAfterMs)은 createApiClient 가 config 에 적는다.
// 실패한 뒤에 오프라인인지 보면 보낸 뒤에 끊긴 요청이 섞인다. 그 요청은 서버에서 끝났을 수 있다.
// 오프라인이면 곧바로 실패한다. 늦게 실패했으면 브라우저가 연결 상태를 잘못 알린 것이라 서버에 닿았을 수 있다.
// 걸린 시간이 음수면 기다리는 사이 기기의 시계가 뒤로 맞춰진 것이라 얼마나 걸렸는지 모른다.
export const isOfflineError = (error) =>
  error?.isAxiosError === true &&
  !error.response &&
  !isTimeoutError(error) &&
  error.config?._sentOffline === true &&
  error.config._failedAfterMs >= 0 &&
  error.config._failedAfterMs <= OFFLINE_FAILURE_LIMIT_MS

// 보낸 요청이 서버에서 끝났는지 모르는 오류인지 본다. 시간 초과, 그 밖에 응답 없이 끝난 요청(네트워크 오류), 504 가 해당한다.
// Nginx 가 60초에 504 로 끊어도 서버는 하던 일을 계속한다. 그 504 에는 CORS 헤더가 없어 브라우저에서는 네트워크 오류로 보인다.
// 응답이 없어도 결과를 아는 오류(중복 요청 차단, 인증 실패, 로컬 미리보기)는 createApiClient 가 axios 오류가 아닌 Error 로 던진다.
// 보낼 때 이미 오프라인이었던 요청도 서버에 닿지 않았으므로 결과를 아는 오류다.
export const isResultUnknownError = (error) =>
  isTimeoutError(error) ||
  (error?.isAxiosError === true && !error.response && !isOfflineError(error)) ||
  error?.response?.status === 504

// FILE, FORM 생성 실패 토스트를 띄워 두는 시간. 결과를 모르면 대시보드에서 확인하라는 안내를 읽을 수 있게 더 오래 둔다.
// submitFileEvent 와 submitFormEvent 는 요청에서 난 오류를 cause 에 담아 던진다.
export const getCreateErrorToastMs = (error) => (isResultUnknownError(error?.cause) ? 5000 : 2000)
