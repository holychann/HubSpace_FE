import { Fragment } from 'react'
import Skeleton from '../../../components/skeleton/Skeleton'

// 이벤트 정보를 불러오는 동안 보이는 '현재 설정' 카드. 항목 이름은 그대로 보여 주고 값 자리만 스켈레톤으로 둔다.
// 항목과 순서, 클래스는 FILE(CsvDetailPage)·FORM(FormDetailPage) 의 실제 카드와 같아, 정보가 들어와도 카드 크기가 거의 바뀌지 않는다.
// SHEET(SheetDetailPage)는 시트 이름을 아래 칸에서 보여 주어 FILE 에서 '현재 파일' 행만 없다.
// examples 는 조회 항목과 입력 예시(SearchColumnsRow)의 [항목 칩, 예시] 폭이다. 항목 수는 불러와야 알 수 있어 가장 적은 2개로 둔다.
// type 은 값 옆에 글자보다 높은 버튼이 있는 행(연필, 폼 링크)이다. 모바일에서 그 행의 높이를 실제와 맞추는 데 쓴다.
const EXAMPLES = [
  [42, 96],
  [42, 132],
]
const ROWS = {
  FILE: [
    { label: '페이지 이름', width: 180, type: 'title' },
    { label: '현재 파일', width: 220 },
    { label: '페이지 ID', width: 120 },
    { label: '생성일', width: 76 },
    { label: '현재 명단', width: 56 },
    { label: '조회 수', width: 40 },
    { label: '자동 종료 예정', width: 76 },
    { label: '조회에 사용할 정보', examples: EXAMPLES },
    { label: '조회 결과에 표시할 정보', chips: [52, 72, 44] },
  ],
  FORM: [
    { label: '페이지 이름', width: 180, type: 'title' },
    { label: '페이지 ID', width: 120 },
    { label: '생성일', width: 76 },
    { label: '현재 응답', width: 48 },
    { label: '조회 수', width: 40 },
    { label: '자동 종료 예정', width: 76 },
    { label: '조회에 사용할 정보', examples: EXAMPLES },
    { label: '연결된 폼', width: 280, type: 'form' },
  ],
}
ROWS.SHEET = ROWS.FILE.filter(({ label }) => label !== '현재 파일')

export default function CurrentSettingsSkeleton({ eventType = 'FILE' }) {
  return (
    <div className='csvDetail-summary' role='status' aria-label='페이지 정보를 불러오는 중입니다'>
      <div className='csvDetail-summary__title'>현재 설정</div>
      <dl className='csvDetail-summary__list csvDetail-summary__list--loading' aria-hidden='true'>
        {ROWS[eventType].map(({ label, width, chips, examples, type }) => (
          <div
            key={label}
            className={`csvDetail-summary__row ${examples ? 'csvDetail-summary__row--examples' : ''}`}
          >
            <dt className='csvDetail-summary__label'>{label}</dt>
            {examples ? (
              <dd className='csvDetail-summary__value csvDetail-summary__value--examples'>
                <div className='csvDetail-summary__examples'>
                  {examples.map(([chipWidth, exampleWidth], index) => (
                    <Fragment key={index}>
                      <Skeleton width={chipWidth} height={22} radius={3} />
                      <Skeleton width={exampleWidth} height={12} />
                    </Fragment>
                  ))}
                </div>
              </dd>
            ) : chips ? (
              <dd className='csvDetail-summary__value csvDetail-summary__chips'>
                {chips.map((chipWidth) => (
                  <Skeleton key={chipWidth} width={chipWidth} height={22} radius={3} />
                ))}
              </dd>
            ) : (
              <dd className={`csvDetail-summary__value${type ? ` csvDetail-summary__value--${type}` : ''}`}>
                <Skeleton width={width} height={12} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  )
}
