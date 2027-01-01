// 구글 시트로 조회 페이지를 만들고 반영하는 API.
// 오류는 axios 오류 그대로 넘긴다. 화면이 상태 코드와 errorCode 로 안내와 이어 할 일을 가른다.
// 스프레드시트 ID 는 서버의 접근 기록에 남지 않게 주소에 넣지 않고 본문으로만 보낸다.
import { apiPostPrivate, apiPutPrivate } from '../utils/ApiUtil.js'
import {
  CREATE_TIMEOUT_MESSAGE,
  SHEET_READ_TIMEOUT_MS,
  SHEET_WRITE_TIMEOUT_MS,
} from './requestTimeout.js'

const getData = (res) => {
  if (res?.success !== true) {
    throw Object.assign(
      new Error(res?.error?.errorMessage || '시트 요청의 응답을 읽지 못했습니다.'),
      { isSheetResponseUnreadable: true },
    )
  }

  return res.data
}

// 2xx 인데 성공이라는 표시가 없는 답이었는지 본다. 서버에서 저장이 끝났는지 모르므로 결과를 아는 실패로 다루지 않는다.
// 이 오류의 message 는 화면에 쓰지 않는다.
export const isSheetResponseUnreadable = (error) => error?.isSheetResponseUnreadable === true

// 구글 시트 선택 창을 여는 데 쓸 토큰과 키
export const fetchSheetPickerToken = async () =>
  getData(
    await apiPostPrivate('/v1/sheets/picker-token', undefined, { timeout: SHEET_READ_TIMEOUT_MS }),
  )

export const fetchSheetTabs = async (spreadsheetId) =>
  getData(
    await apiPostPrivate('/v1/sheets/tabs', { spreadsheetId }, { timeout: SHEET_READ_TIMEOUT_MS }),
  )

export const fetchSheetRows = async (spreadsheetId, sheetId) =>
  getData(
    await apiPostPrivate(
      '/v1/sheets/rows',
      { spreadsheetId, sheetId },
      { timeout: SHEET_READ_TIMEOUT_MS },
    ),
  )

// 엑셀 만들기(submitFileEvent)처럼 본문의 success 로 결과를 가를 수 있게 응답 본문을 그대로 돌려준다.
// data.eventId 는 자바스크립트가 정확히 담지 못하는 큰 숫자라 끝자리가 바뀐다. 주소나 요청에 쓰지 않는다.
// 대시보드에서 방금 만든 카드를 찾을 때만 쓴다(isCreatedCard).
export const createSheetEvent = ({
  eventTitle,
  spreadsheetId,
  sheetId,
  searchColumns,
  displayColumns,
  searchPlaceholders,
}) =>
  apiPostPrivate(
    '/v1/events/sheet',
    { eventTitle, spreadsheetId, sheetId, searchColumns, displayColumns, searchPlaceholders },
    { timeout: SHEET_WRITE_TIMEOUT_MS, timeoutErrorMessage: CREATE_TIMEOUT_MESSAGE },
  )

// 연결된 시트를 다시 읽어 명단을 통째로 바꾼다. 반영 결과를 돌려준다.
export const syncSheet = async (eventId) =>
  getData(
    await apiPostPrivate(`/v1/events/${eventId}/sheet/sync`, undefined, {
      timeout: SHEET_WRITE_TIMEOUT_MS,
    }),
  )

// 시트, 탭, 항목을 다시 골라 연결하고 바로 반영한다. 반영 결과를 돌려준다.
export const relinkSheet = async (
  eventId,
  { spreadsheetId, sheetId, searchColumns, displayColumns, searchPlaceholders },
) =>
  getData(
    await apiPutPrivate(
      `/v1/events/${eventId}/sheet`,
      { spreadsheetId, sheetId, searchColumns, displayColumns, searchPlaceholders },
      { timeout: SHEET_WRITE_TIMEOUT_MS },
    ),
  )
