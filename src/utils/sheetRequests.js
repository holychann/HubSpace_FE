// 구글 시트를 읽는 요청. SheetSourcePicker 와 그 부품을 쓰는 화면이 함께 쓴다.
// 탭을 빠르게 오가며 같은 탭을 다시 고르거나, 토큰을 기다리다 나갔다 돌아와 다시 누르면 먼저 보낸 요청의 답을 함께 기다린다.
import { fetchSheetPickerToken, fetchSheetRows, fetchSheetTabs } from '../apis/sheetApi'
import { getAuthSessionId } from './authStorage'
import { toSheetDataset } from './sheetDataset'
import { findTabsError, toSheetReadError } from './sheetSource'
import { createSessionSingleFlight } from './singleFlight'

const singleFlight = createSessionSingleFlight(getAuthSessionId)

export const requestPickerToken = () => singleFlight('picker-token', fetchSheetPickerToken)

/**
 * 시트의 보이는 탭을 읽는다. 읽지 못했거나 보이는 탭이 없으면 던지지 않고 까닭을 error 에 담는다.
 * @returns {Promise<{ tabs: { sheetId: number, title: string }[], error: { kind: string, message: string } | null }>}
 */
export const readSheetTabs = async (spreadsheetId) => {
  try {
    const { tabs } = await singleFlight(`tabs:${spreadsheetId}`, () =>
      fetchSheetTabs(spreadsheetId),
    )
    return { tabs, error: findTabsError(tabs) }
  } catch (error) {
    return { tabs: [], error: toSheetReadError(error) }
  }
}

/**
 * 탭의 명단을 읽는다. 읽지 못했거나 명단으로 쓸 수 없으면 dataset 은 null 이고 까닭은 error 에 담는다.
 * @param {{ sheetId: number, title: string }} tab
 */
export const readSheetRows = async (spreadsheetId, tab) => {
  try {
    const { rows } = await singleFlight(`rows:${spreadsheetId}:${tab.sheetId}`, () =>
      fetchSheetRows(spreadsheetId, tab.sheetId),
    )
    const { dataset, error } = toSheetDataset(rows, tab.title)
    return { dataset: dataset ?? null, error: error ? { kind: 'content', message: error } : null }
  } catch (error) {
    return { dataset: null, error: toSheetReadError(error, tab.title) }
  }
}
