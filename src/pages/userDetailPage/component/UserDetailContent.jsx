import { getLookupDescription, getUserFieldPlaceholder } from '../../userResultPage/utils/UserFieldConfig'
import { getSearchPlaceholder } from '../../../utils/searchPlaceholders'
import '../entry/UserDetailPage.css'

export default function UserDetailContent({
  eventDetail,
  values = {},
  onChange,
  onSubmit,
}) {
  return (
    <div className='user-detail__container'>
      <div className='user-detail__card'>
        <h1 className='user-detail__title'>{eventDetail.eventTitle || '신청 조회'}</h1>
        <p className='user-detail__description'>{getLookupDescription(eventDetail)}</p>

        <form
          id='user-detail-form'
          className='user-detail__form'
          onSubmit={onSubmit}
          // 브라우저 기본 검증 말풍선 대신 제출 시 토스트로 안내한다
          noValidate
        >
          {eventDetail.searchColumns.map((columnName) => (
            <div className='user-detail__field' key={columnName}>
              <label htmlFor={columnName} className='user-detail__label'>
                {columnName}
              </label>
              <input
                type='text'
                id={columnName}
                name={columnName}
                className='user-detail__input'
                // 운영자가 적은 입력 예시. 없으면 항목 이름으로 만든 안내를 쓴다.
                placeholder={
                  getSearchPlaceholder(eventDetail.searchPlaceholders, columnName) ||
                  getUserFieldPlaceholder(columnName)
                }
                value={values[columnName] ?? ''}
                onChange={onChange}
                required
              />
            </div>
          ))}
        </form>
      </div>
    </div>
  )
}
