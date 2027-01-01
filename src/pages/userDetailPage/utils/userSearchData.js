/**
 * 조회 화면의 입력값(조회 항목 이름 → 신청자가 넣은 값)의 처음 값. 결과 화면에서 돌아왔으면 넣었던 값에서 시작한다.
 * 항목 이름이 '__proto__' 여도 자기 속성이 되도록 Object.fromEntries 로 만든다.
 * @param {string[]} searchColumns
 * @param {object | undefined} restored 화면 기록에 남긴 입력값. 누구나 고칠 수 있어 글자만 받는다
 */
export const createUserSearchData = (searchColumns, restored) =>
  Object.fromEntries(
    searchColumns.map((columnName) => {
      const restoredValue = restored?.[columnName]
      return [columnName, typeof restoredValue === 'string' ? restoredValue : '']
    }),
  )
