// node --test 로 실행한다. 같은 명단이면 항목 고르기 칸과 대시보드 카드가 같은 문장으로 알리는지 본다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getDuplicateKeyNotice } from './csvDuplicateKeys.js'
import { getUnsearchableRowNotice } from './csvUnsearchableRows.js'
import { getIssueTexts } from './sheetSync.js'

const toRowNumbers = (count, start) => Array.from({ length: count }, (_, i) => start + i)

// 서버의 반영 결과. 서버는 목록마다 10개까지만 주고 전체 개수는 따로 준다(SheetRowCheck).
const getCardTexts = ({ missingRows = [], groups = [] }) =>
  getIssueTexts({
    missingRowCount: missingRows.length,
    missingColumns: [...new Set(missingRows.flatMap(({ columns }) => columns))],
    missingRows: missingRows.slice(0, 10),
    duplicateGroupCount: groups.length,
    duplicateGroups: groups.slice(0, 10).map(({ rowNumbers }) => ({
      rowNumbers: rowNumbers.slice(0, 10),
      rowCount: rowNumbers.length,
    })),
  }).map(({ text }) => text)

test('조회 항목이 빈 행을 카드와 같은 문장으로 알린다', () => {
  for (const count of [1, 2, 3, 5, 36, 1200]) {
    for (const columns of [['학번'], ['전화번호'], ['이름', '학번']]) {
      const missingRows = toRowNumbers(count, 990).map((rowNumber) => ({ rowNumber, columns }))
      const { emphasis } = getUnsearchableRowNotice({ searchableCount: 0, missingRows })
      assert.deepEqual([emphasis], getCardTexts({ missingRows }), `${count}행 ${columns}`)
    }
  }
})

test('조회 정보가 겹친 행을 카드와 같은 문장으로 알린다', () => {
  const getGroups = (groupCount, rowCount) =>
    toRowNumbers(groupCount, 0).map((order) => ({
      rowNumbers: toRowNumbers(rowCount, 2 + order * rowCount),
    }))
  for (const groups of [
    getGroups(1, 2),
    getGroups(1, 3),
    getGroups(1, 15),
    getGroups(1, 1200),
    getGroups(2, 2),
    getGroups(3, 4),
    getGroups(1500, 2),
  ]) {
    const { emphasis } = getDuplicateKeyNotice(groups, 2)
    assert.deepEqual([emphasis], getCardTexts({ groups }), emphasis)
  }
})
