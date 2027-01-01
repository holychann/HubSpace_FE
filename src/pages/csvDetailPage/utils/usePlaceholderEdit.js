import { useState } from 'react'
import { NO_SEARCH_PLACEHOLDERS, omitSearchPlaceholders } from '../../../utils/searchPlaceholders'

const NOT_EDITING = { editingColumn: null, inputs: NO_SEARCH_PLACEHOLDERS }

const trimValues = (values) =>
  Object.fromEntries(Object.entries(values).map(([column, text]) => [column, text.trim()]))

// 고치던 예시를 확인한 예시로 옮긴다.
const confirmInputs = ({ edited, inputs }) => ({
  ...NOT_EDITING,
  edited: { ...edited, ...trimValues(inputs) },
})

/**
 * '현재 설정' 카드에서 입력 예시를 고치는 상태. 파일, 시트, 폼 상세정보 화면이 함께 쓴다.
 * 한 번에 한 항목(editingColumn)만 고친다. 고치는 항목이 없으면 null 이다.
 * edited 는 확인한 예시, inputs 는 고치는 중인 예시다. 둘 다 바꾼 항목만 담아 서버의 예시에 덮어 쓴다(getEditState).
 * 파일을 다 읽은 뒤처럼 늦게 불러도 그때의 값에 적용되도록 앞의 상태에서 이어 바꾼다.
 * @param {() => object} getInitialEdited 화면을 떠났다 돌아왔을 때 되살릴 예시
 */
export function usePlaceholderEdit(getInitialEdited = () => NO_SEARCH_PLACEHOLDERS) {
  const [state, setState] = useState(() => ({ ...NOT_EDITING, edited: getInitialEdited() }))

  return {
    ...state,
    start: (column) => setState((prev) => ({ ...confirmInputs(prev), editingColumn: column })),
    change: (column, text) =>
      setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [column]: text } })),
    confirm: () => setState(confirmInputs),
    cancel: () => setState((prev) => ({ ...prev, ...NOT_EDITING })),
    // 서버에 저장된 뒤. 이제 서버의 예시를 따른다.
    reset: () => setState({ ...NOT_EDITING, edited: NO_SEARCH_PLACEHOLDERS }),
    // 이 항목들의 예시가 저장된 것을 확인한 뒤. 아직 보내지 않은 다른 항목의 것은 남긴다.
    dropSaved: (columns) =>
      setState((prev) => ({
        ...NOT_EDITING,
        edited: omitSearchPlaceholders(columns, confirmInputs(prev).edited),
      })),
  }
}
