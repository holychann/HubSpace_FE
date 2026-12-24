// FILE 명단에서 조회 정보(조회 항목 값의 조합)가 같은 행을 찾는다. 생성·명단 교체 화면의 사전 안내에 쓴다.
// 같은지는 백엔드 조회 규칙(MatchAnswersUtil#normalize)과 같은 정규화 값으로 판단한다.
// 정규화 값이 같은 행은 조회하면 첫 행만 나오거나(값까지 같은 행), 결과가 달라 찾지 못한다(표기만 다른 행).
import { javaTrim } from './csvDatasetParser.js'

// Unicode White_Space 전체(전각 공백, NBSP, U+0085 포함). Java 의 \p{IsWhite_Space} 와 같다.
const WHITE_SPACE = /\p{White_Space}+/gu
const ASCII_UPPER = /[A-Z]/g
const ASCII_DIGIT = /[0-9]/
// 값 전체가 숫자와 이 기호로만 이루어진 경우(전화번호, 학번 등)에만 기호를 지운다. 이메일처럼 문자가 섞인 값은 그대로 둔다.
const DIGITS_AND_SEPARATORS = /^[0-9\-–—./()]+$/
const SEPARATORS = /[-–—./()]/g

/**
 * 표기 차이(전각 문자, 공백, 영문 대소문자, 숫자 값의 구분 기호)를 없앤 비교용 값.
 * 소문자화는 ASCII 영문만 한다(전각 영문은 NFKC 에서 ASCII 가 된다).
 * @param {string | null | undefined} value
 */
export const normalizeLookupValue = (value) => {
  if (value == null) return ''

  const normalized = value
    .normalize('NFKC')
    .replace(WHITE_SPACE, '')
    .replace(ASCII_UPPER, (char) => char.toLowerCase())

  if (ASCII_DIGIT.test(normalized) && DIGITS_AND_SEPARATORS.test(normalized)) {
    return normalized.replace(SEPARATORS, '')
  }
  return normalized
}

/** 백엔드가 빈 값으로 보는지(공백·제어 문자뿐인 값 포함). 이런 값이 든 행은 그 항목으로 조회할 수 없다. */
export const isBlankLookupValue = (value) => javaTrim(normalizeLookupValue(value)) === ''

/** 조회 항목이 2~3개로 올바르게 선택됐으면 각 항목의 열 번호, 아니면 null */
export const getSearchColumnIndexes = (headers, searchColumns) => {
  if (
    searchColumns.length < 2 ||
    searchColumns.length > 3 ||
    new Set(searchColumns).size !== searchColumns.length
  ) {
    return null
  }

  const columnIndexes = searchColumns.map((column) => headers.indexOf(column))
  return columnIndexes.includes(-1) ? null : columnIndexes
}

// 정규화 값에는 공백 문자가 남지 않으므로 줄바꿈으로 이으면 서로 다른 조합이 같은 키가 되지 않는다.
const KEY_SEPARATOR = '\n'

// 조회 항목 값이 하나라도 비어 있는 행은 null 을 돌려준다.
// 백엔드는 빈 입력과 제어 문자뿐인 입력으로는 조회하지 않으므로(normalizeQuery) 그런 행끼리는 조회에서 겹치지 않는다.
const toLookupKey = (cells, columnIndexes) => {
  const values = []
  for (const index of columnIndexes) {
    const value = normalizeLookupValue(cells[index])
    if (javaTrim(value) === '') return null
    values.push(value)
  }
  return values.join(KEY_SEPARATOR)
}

/**
 * 조회 정보가 같은 행을 묶어 돌려준다. 조회 항목이 2~3개로 올바르게 선택됐을 때만 검사한다.
 * 조회 항목 값이 비어 있는 행은 검사하지 않는다(빈 값끼리 묶지 않는다).
 * rows 는 파일 순서여야 한다. 그래서 묶음은 첫 행 번호 순, rowNumbers 는 오름차순이 된다.
 * @param {{ headers: string[], rows: { rowNumber: number, cells: string[] }[], searchColumns: string[] }} dataset
 * @returns {{ rowNumbers: number[] }[]}
 */
export const findDuplicateLookupKeys = ({ headers, rows, searchColumns }) => {
  const columnIndexes = getSearchColumnIndexes(headers, searchColumns)
  if (columnIndexes === null) return []

  const rowNumbersByKey = new Map()
  for (const { rowNumber, cells } of rows) {
    const key = toLookupKey(cells, columnIndexes)
    if (key === null) continue

    const rowNumbers = rowNumbersByKey.get(key)
    if (rowNumbers) rowNumbers.push(rowNumber)
    else rowNumbersByKey.set(key, [rowNumber])
  }

  const groups = []
  for (const rowNumbers of rowNumbersByKey.values()) {
    if (rowNumbers.length > 1) groups.push({ rowNumbers })
  }
  return groups
}

const CHECK_LIST_HELP = '명단의 중복 행을 확인하거나 조회 항목을 바꿔 주세요.'

/**
 * 조회 정보가 같은 행 안내 문구. 강조 문장(어느 행이 같은지)과 보조 문장(어떻게 하면 되는지)으로 나눈다.
 * 조회 항목을 더 고를 수 있으면(3개 미만) 추가를, 이미 3개면 명단 확인을 권한다.
 * @param {{ rowNumbers: number[] }[]} groups findDuplicateLookupKeys 의 결과
 * @param {number} searchColumnCount 선택한 조회 항목 수
 * @returns {{ emphasis: string, secondary: string } | null} 겹치는 행이 없으면 null
 */
export const getDuplicateKeyNotice = (groups, searchColumnCount) => {
  if (groups.length === 0) return null

  const canAddColumn = searchColumnCount < 3
  const { rowNumbers } = groups[0]

  if (groups.length > 1) {
    return {
      emphasis: `${rowNumbers[0]}·${rowNumbers[1]}행 외 ${groups.length - 1}곳의 조회 정보가 같아요.`,
      secondary: canAddColumn ? '구분하려면 조회 항목을 추가해 주세요.' : CHECK_LIST_HELP,
    }
  }

  if (rowNumbers.length === 2) {
    return {
      emphasis: `${rowNumbers[0]}행과 ${rowNumbers[1]}행의 조회 정보가 같아요.`,
      secondary: canAddColumn ? '두 행을 구분하려면 조회 항목을 추가해 주세요.' : CHECK_LIST_HELP,
    }
  }

  return {
    emphasis:
      rowNumbers.length === 3
        ? `${rowNumbers.join('·')}행의 조회 정보가 같아요.`
        : `${rowNumbers[0]}·${rowNumbers[1]}행 등 ${rowNumbers.length}개 행의 조회 정보가 같아요.`,
    secondary: canAddColumn ? '행들을 구분하려면 조회 항목을 추가해 주세요.' : CHECK_LIST_HELP,
  }
}
