// node --test 로 실행한다. 정규화 결과는 백엔드 MatchAnswersUtil#normalize 와 같아야 한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  findDuplicateLookupKeys,
  getDuplicateKeyNotice,
  normalizeLookupValue,
} from './csvDuplicateKeys.js'
import { parseCsvDataset } from './csvDatasetParser.js'

// [입력, 기대값]. 기대값은 MatchAnswersUtil#normalize 를 Java 로 실행해 얻은 값이다.
// 규칙을 바꿀 때는 백엔드와 함께 바꾸고 이 표를 다시 맞춘다.
const NORMALIZE_CASES = [
  // 공백 제거: Unicode White_Space 전체(탭·줄바꿈, NBSP, U+0085, 전각 공백, 줄·문단 구분자 등)
  [' 홍 길 동 ', '홍길동'],
  ['김 철수', '김철수'],
  ['A\u0009B\u000AC', 'abc'],
  ['a\u000Bb\u000Cc\u000Dd', 'abcd'],
  [' ', ''],
  [' ', ''],
  ['　', ''],
  ['\u0085', ''],
  [' ', ''],
  [' ', ''],
  ['a b', 'ab'],
  ['a b b', 'abb'],
  ['a b', 'ab'],
  ['a b', 'ab'],
  ['a b', 'ab'],
  // White_Space 가 아닌 문자는 남는다(폭 없는 공백, BOM, 제어 문자 등)
  ['​', '​'],
  ['﻿', '﻿'],
  ['a᠎b', 'a᠎b'],
  ['a⁠b', 'a⁠b'],
  ['\u001C', '\u001C'],
  ['a\u001Fb', 'a\u001Fb'],
  [' \u0001 ', '\u0001'],
  // NFKC: 전각 영문·숫자·기호, 원문자, 합자, 조합형 문자
  ['ＨＯＮＧ　ｇｉｌ', 'honggil'],
  ['ｋ', 'k'],
  ['１２３', '123'],
  ['①', '1'],
  ['⑴', '1'],
  ['½', '1⁄2'],
  ['ﬁ', 'fi'],
  ['é', 'é'],
  ['ｶﾞ', 'ガ'],
  ['㈱', '(株)'],
  // 소문자화: ASCII A-Z 만. 그 밖의 대문자는 그대로 둔다
  ['Hong GilDong', 'honggildong'],
  ['KIM철수', 'kim철수'],
  ['Z', 'z'],
  ['[', '['],
  ['@', '@'],
  ['ÀB', 'Àb'],
  ['İstanbul', 'İstanbul'],
  ['ΣΑΣ', 'ΣΑΣ'],
  ['Straße', 'straße'],
  // 숫자가 있고 값 전체가 숫자·구분 기호(- – — . / ( ))뿐이면 기호를 지운다
  ['010-1234-5678', '01012345678'],
  ['010.1234.5678', '01012345678'],
  ['010 1234 5678', '01012345678'],
  ['010–1234—5678', '01012345678'],
  ['(02)123-4567', '021234567'],
  ['2026/01/02', '20260102'],
  ['０１０－１２３４－５６７８', '01012345678'],
  ['２０２６．０１．０２', '20260102'],
  ['１／２', '12'],
  ['（１）', '1'],
  ['①-②', '12'],
  ['–1', '1'],
  ['1.0', '10'],
  ['1.', '1'],
  ['1()', '1'],
  ['0', '0'],
  // 숫자가 없거나 다른 문자가 섞이면 기호를 지우지 않는다
  ['---', '---'],
  ['-', '-'],
  ['()', '()'],
  ['.', '.'],
  ['—', '—'],
  ['a-b', 'a-b'],
  ['1-a', '1-a'],
  ['a.1', 'a.1'],
  ['A@B.Com', 'a@b.com'],
  ['+82-10-1234-5678', '+82-10-1234-5678'],
  ['09:00', '09:00'],
  ['3,000', '3,000'],
  ['(주)회사', '(주)회사'],
  ['ＡＢＣ－１２３', 'abc-123'],
  // 구분 기호 목록에 없는 하이픈·마침표 닮은 문자는 남는다
  ['1−2', '1−2'],
  ['1‐2', '1‐2'],
  ['1‑2', '1‐2'],
  ['1。2', '1。2'],
  // 그 밖
  ['홍길동', '홍길동'],
  ['', ''],
  ['😀', '😀'],
  ['\uD800', '\uD800'],
]

const SAMPLE_HEADERS = ['이름', '학번', '전화번호', '결과']

// 2행부터 차례로 번호를 붙인 행 목록
const toRows = (...cellRows) => cellRows.map((cells, index) => ({ rowNumber: index + 2, cells }))

const find = (rows, searchColumns, headers = SAMPLE_HEADERS) =>
  findDuplicateLookupKeys({ headers, rows, searchColumns })

const encode = (text) => new TextEncoder().encode(text)

test('정규화 결과가 백엔드 MatchAnswersUtil#normalize 와 같다', () => {
  for (const [input, expected] of NORMALIZE_CASES) {
    assert.equal(normalizeLookupValue(input), expected, `입력: ${JSON.stringify(input)}`)
  }
})

test('값이 없으면 빈 문자열로 정규화한다', () => {
  assert.equal(normalizeLookupValue(null), '')
  assert.equal(normalizeLookupValue(undefined), '')
})

test('조회 항목 값이 완전히 같은 행을 묶는다', () => {
  const rows = toRows(
    ['홍길동', '2026001', '010-1111-2222', '합격'],
    ['홍길동', '2026001', '010-3333-4444', '불합격'],
    ['김철수', '2026002', '010-5555-6666', '합격'],
  )

  assert.deepEqual(find(rows, ['이름', '학번']), [{ rowNumbers: [2, 3] }])
})

test('표기만 다른 행(공백, 대소문자, 전각, 숫자 구분 기호)도 같은 조회 정보로 묶는다', () => {
  const rows = toRows(
    ['홍 길동', '2026001', '010-1111-2222', '합격'],
    ['홍길동', '2026001', '01011112222', '합격'],
    ['Kim', '2026002', '010.3333.4444', '합격'],
    ['ｋｉｍ', '2026002', '(010)3333-4444', '합격'],
    ['박영희', '2026003', '010-7777-8888', '합격'],
  )

  assert.deepEqual(find(rows, ['이름', '전화번호']), [{ rowNumbers: [2, 3] }, { rowNumbers: [4, 5] }])
})

test('조회 항목 중 하나라도 다르면 묶지 않는다', () => {
  const rows = toRows(
    ['홍길동', '2026001', '010-1111-2222', '합격'],
    ['홍길동', '2026002', '010-1111-2222', '합격'],
  )

  assert.deepEqual(find(rows, ['이름', '학번']), [])
  assert.deepEqual(find(rows, ['이름', '전화번호']), [{ rowNumbers: [2, 3] }])
  // 조회 항목을 하나 더 고르면 구분된다.
  assert.deepEqual(find(rows, ['이름', '전화번호', '학번']), [])
})

test('자릿수가 다른 숫자는 다른 값으로 본다', () => {
  const rows = toRows(
    ['홍길동', '990101', '010-1111-2222', '합격'],
    ['홍길동', '19990101', '010-1111-2222', '합격'],
  )

  assert.deepEqual(find(rows, ['이름', '학번']), [])
})

test('조회 항목 값이 비어 있는 행은 검사하지 않고 빈 값끼리 묶지도 않는다', () => {
  const rows = toRows(
    ['홍길동', '', '010-1111-2222', '합격'],
    ['홍길동', '', '010-1111-2222', '합격'],
    ['', '2026003', '010-3333-4444', '합격'],
    ['', '2026003', '010-3333-4444', '합격'],
    ['', '', '', ''],
    ['', '', '', ''],
  )

  assert.deepEqual(find(rows, ['이름', '학번']), [])
  // 비어 있지 않은 조회 항목만 고르면 같은 행이 다시 잡힌다.
  assert.deepEqual(find(rows, ['이름', '전화번호']), [{ rowNumbers: [2, 3] }])
})

test('정규화하면 비는 값(공백 문자뿐, 제어 문자뿐)도 빈 값으로 본다', () => {
  const rows = toRows(
    ['홍길동', ' ', '1', '합격'],
    ['홍길동', '　', '1', '합격'],
    ['김철수', ' \u0001 ', '2', '합격'],
    ['김철수', ' \u0001 ', '2', '합격'],
  )

  assert.deepEqual(find(rows, ['이름', '학번']), [])
})

test('숫자 없이 구분 기호만 있는 값은 빈 값이 아니라 그대로 비교한다', () => {
  const rows = toRows(['홍길동', '-', '1', '합격'], ['홍길동', '-', '2', '합격'], ['홍길동', '.', '3', '합격'])

  assert.deepEqual(find(rows, ['이름', '학번']), [{ rowNumbers: [2, 3] }])
})

test('값이 서로 다른 칸에 나뉘어 있어도 이어 붙여 같다고 보지 않는다', () => {
  const rows = toRows(['ab', 'c', '1', '합격'], ['a', 'bc', '2', '합격'])

  assert.deepEqual(find(rows, ['이름', '학번']), [])
})

test('조회 항목이 2~3개로 올바르게 선택됐을 때만 검사한다', () => {
  const rows = toRows(
    ['홍길동', '2026001', '010-1111-2222', '합격'],
    ['홍길동', '2026001', '010-1111-2222', '합격'],
  )

  assert.deepEqual(find(rows, []), [])
  assert.deepEqual(find(rows, ['이름']), [])
  assert.deepEqual(find(rows, ['이름', '이름']), [])
  assert.deepEqual(find(rows, ['이름', '없는 항목']), [])
  assert.deepEqual(find(rows, ['이름', '학번', '전화번호', '결과']), [])
  assert.deepEqual(find(rows, ['이름', '학번']), [{ rowNumbers: [2, 3] }])
  assert.deepEqual(find(rows, ['이름', '학번', '전화번호']), [{ rowNumbers: [2, 3] }])
})

test('조회 항목을 고른 순서와 파일의 열 순서가 달라도 같은 결과를 낸다', () => {
  const rows = toRows(
    ['홍길동', '2026001', '010-1111-2222', '합격'],
    ['홍길동', '2026001', '010-9999-0000', '합격'],
  )

  assert.deepEqual(find(rows, ['학번', '이름']), find(rows, ['이름', '학번']))
})

test('묶음은 첫 행 번호 순이고 행 번호는 건너뛴 빈 행을 포함한 실제 파일 행 번호다', () => {
  // 1행 헤더, 2행 김철수, 3행 빈 행, 4행 홍길동, 5행 김철수, 6행 공백뿐인 행, 7행 홍길동, 8행 박영희, 9행 홍길동
  const dataset = parseCsvDataset(
    encode(
      [
        '이름,학번,결과',
        '김철수,2026002,합격',
        '',
        '홍길동,2026001,합격',
        ' 김 철수 , 2026002,불합격',
        ' , , ',
        '홍 길동,2026-001,합격',
        '박영희,2026003,합격',
        '홍길동,2026001,합격',
        '',
      ].join('\r\n'),
    ),
    '명단.xlsx',
  )

  assert.deepEqual(
    findDuplicateLookupKeys({ ...dataset, searchColumns: ['이름', '학번'] }),
    [{ rowNumbers: [2, 5] }, { rowNumbers: [4, 7, 9] }],
  )
  assert.deepEqual(
    findDuplicateLookupKeys({ ...dataset, searchColumns: ['이름', '결과'] }),
    [{ rowNumbers: [4, 7, 9] }],
  )
})

test('5만 행 명단도 한 번 훑어 묶는다', () => {
  const rows = Array.from({ length: 50_000 }, (_, index) => ({
    rowNumber: index + 2,
    // 100행마다 앞 행과 같은 사람을 표기만 바꿔 넣는다.
    cells:
      index % 100 === 99
        ? [`참가자 ${index - 1}`, `２０２６-${index - 1}`, '합격']
        : [`참가자${index}`, `2026${index}`, '합격'],
  }))

  const groups = findDuplicateLookupKeys({
    headers: ['이름', '학번', '결과'],
    rows,
    searchColumns: ['이름', '학번'],
  })

  assert.equal(groups.length, 500)
  assert.deepEqual(groups[0], { rowNumbers: [100, 101] })
  assert.deepEqual(groups[499], { rowNumbers: [50_000, 50_001] })
})

test('겹치는 행이 없으면 안내 문구가 없다', () => {
  assert.equal(getDuplicateKeyNotice([], 2), null)
})

test('한 곳에서 두 행이 겹치면 두 행 번호를 모두 알린다', () => {
  const groups = [{ rowNumbers: [2, 3] }]

  assert.deepEqual(getDuplicateKeyNotice(groups, 2), {
    emphasis: '2행, 3행은 조회 정보가 서로 같아요.',
    secondary: '두 행을 구분하려면 조회 항목을 추가해 주세요.',
  })
  assert.deepEqual(getDuplicateKeyNotice(groups, 3), {
    emphasis: '2행, 3행은 조회 정보가 서로 같아요.',
    secondary: '명단의 중복 행을 확인하거나 조회 항목을 바꿔 주세요.',
  })
})

test('한 곳에서 세 행 이상 겹치면 앞의 두 행과 행 수를 알린다', () => {
  assert.deepEqual(getDuplicateKeyNotice([{ rowNumbers: [2, 3, 7] }], 2), {
    emphasis: '2행, 3행 등 3개 행은 조회 정보가 서로 같아요.',
    secondary: '행들을 구분하려면 조회 항목을 추가해 주세요.',
  })
  assert.deepEqual(getDuplicateKeyNotice([{ rowNumbers: [2, 3, 7, 12] }], 2), {
    emphasis: '2행, 3행 등 4개 행은 조회 정보가 서로 같아요.',
    secondary: '행들을 구분하려면 조회 항목을 추가해 주세요.',
  })
  assert.deepEqual(getDuplicateKeyNotice([{ rowNumbers: [2, 3, 7, 12, 40] }], 3), {
    emphasis: '2행, 3행 등 5개 행은 조회 정보가 서로 같아요.',
    secondary: '명단의 중복 행을 확인하거나 조회 항목을 바꿔 주세요.',
  })
})

test('여러 곳에서 겹치면 첫 묶음의 두 행과 나머지 묶음 수를 알린다', () => {
  assert.deepEqual(getDuplicateKeyNotice([{ rowNumbers: [2, 3] }, { rowNumbers: [5, 9] }], 2), {
    emphasis: '2행, 3행 외 1곳은 조회 정보가 서로 같아요.',
    secondary: '구분하려면 조회 항목을 추가해 주세요.',
  })
  assert.deepEqual(
    getDuplicateKeyNotice(
      [{ rowNumbers: [4, 7, 9] }, { rowNumbers: [5, 6] }, { rowNumbers: [10, 11] }],
      3,
    ),
    {
      emphasis: '4행, 7행 외 2곳은 조회 정보가 서로 같아요.',
      secondary: '명단의 중복 행을 확인하거나 조회 항목을 바꿔 주세요.',
    },
  )
})
