import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import ServiceAdminPagination from '../../../components/serviceAdmin/ServiceAdminPagination'
import ServiceAdminTabs from '../../../components/serviceAdmin/ServiceAdminTabs'
import Skeleton from '../../../components/skeleton/Skeleton'
import { fetchMembers } from '../apis/serviceAdminApi'
import { useServiceAdminResource } from '../apis/useServiceAdminResource'
import CountCell from '../component/CountCell'
import MemberStatus from '../component/MemberStatus'
import {
  changeSearchText,
  createSearchInput,
  endComposition,
  getPendingQuery,
  SEARCH_MAX_LENGTH,
  startComposition,
  syncSearchInput,
  toSearchQuery,
} from '../utils/memberSearchInput'
import {
  formatCount,
  formatDate,
  getMemberName,
  getPageBeyondLast,
  getPermissionLabel,
} from '../utils/serviceAdminFormat'
import { getPageParam, withQuery } from '../utils/serviceAdminQuery'
import './ServiceAdminMembersPage.css'

const SEARCH_DELAY_MS = 300
const SKELETON_COUNT = 10

const getListPath = ({ status, q, page }) =>
  withQuery('/admin/members', { status, q, page: page > 1 ? page : null })

const getEmptyMessage = ({ status, q }) => {
  if (q) return `‘${q}’에 맞는 회원이 없어요.`
  return status ? '이용 정지된 회원이 없어요.' : '회원이 없어요.'
}

function MemberRow({ member, listSearch }) {
  const navigate = useNavigate()
  const path = `/admin/members/${member.id}`
  // 상세에서 뒤로 링크를 눌러도 보던 탭·검색어·페이지로 돌아온다.
  const state = { listSearch }

  // 행 어디를 눌러도 상세로 간다. 닉네임 링크는 제 할 일을 하게 두고, 글자를 끌어서 고르는 중이면 옮기지 않는다.
  const handleClick = (e) => {
    if (e.target.closest('a') || window.getSelection()?.toString()) return
    navigate(path, { state })
  }

  return (
    <tr className='serviceAdminMembers-row' onClick={handleClick}>
      <td className='serviceAdmin-table__main'>
        <Link to={path} state={state} className='serviceAdminMembers-name'>
          {getMemberName(member)}
        </Link>
        <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>{member.email || '-'}</span>
      </td>
      <td className='serviceAdmin-table__wideOnly'>
        <span className='serviceAdmin-ellipsis' title={member.email ?? undefined}>
          {member.email || '-'}
        </span>
      </td>
      <td className='serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
        {getPermissionLabel(member.googleFormPermission)}
      </td>
      <td className='serviceAdmin-table__side'>
        <MemberStatus status={member.status} />
        <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>
          페이지 {formatCount(member.totalPageCount)}개
        </span>
      </td>
      <CountCell value={member.activePageCount} />
      <CountCell value={member.totalPageCount} />
      <td className='serviceAdmin-table__number serviceAdmin-table__muted serviceAdmin-table__wideOnly'>
        {formatDate(member.createdAt)}
      </td>
    </tr>
  )
}

function SkeletonRow() {
  return (
    <tr aria-hidden='true'>
      <td className='serviceAdmin-table__main'>
        <Skeleton width={64} height={16} />
        <span className='serviceAdmin-compactOnly serviceAdmin-table__sub'>
          <Skeleton width={160} height={14} />
        </span>
      </td>
      <td className='serviceAdmin-table__wideOnly'>
        <Skeleton width='50%' height={14} />
      </td>
      <td className='serviceAdmin-table__wideOnly'>
        <Skeleton width={48} height={14} />
      </td>
      <td className='serviceAdmin-table__side'>
        <Skeleton width={40} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={16} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={16} height={14} />
      </td>
      <td className='serviceAdmin-table__number serviceAdmin-table__wideOnly'>
        <Skeleton width={72} height={14} />
      </td>
    </tr>
  )
}

// 회원 목록 (/admin/members, Figma 817:5203). 탭·검색어·페이지는 주소에 두어 상세에서 뒤로 오면 같은 목록이 보인다.
export default function ServiceAdminMembersPage() {
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const { search, key: locationKey } = useLocation()
  const [searchParams] = useSearchParams()
  const status = searchParams.get('status') === 'LOCKED' ? 'LOCKED' : ''
  const q = toSearchQuery(searchParams.get('q'))
  const page = getPageParam(searchParams.get('page'))

  const query = useMemo(() => ({ status, q, page }), [status, q, page])
  const { data, lastData, error, retry } = useServiceAdminResource(fetchMembers, query)

  const [input, setInput] = useState(() => createSearchInput({ q, locationKey }))
  const syncedInput = syncSearchInput(input, { q, locationKey, navigationType })
  if (syncedInput !== input) setInput(syncedInput)

  // 입력이 멈추면 첫 페이지부터 찾는다. 글자마다 뒤로 가기 기록이 쌓이지 않게 주소를 바꿔 쓴다.
  const pendingQuery = getPendingQuery(syncedInput)
  useEffect(() => {
    if (pendingQuery === null) return undefined
    const timer = window.setTimeout(
      () => navigate(getListPath({ status, q: pendingQuery, page: 1 }), { replace: true }),
      SEARCH_DELAY_MS,
    )
    return () => window.clearTimeout(timer)
  }, [pendingQuery, status, navigate])

  // 조치 뒤 목록이 줄어 지금 페이지가 비었으면 마지막 페이지를 보여 준다.
  const lastPage = data ? getPageBeyondLast(data) : null
  useEffect(() => {
    if (lastPage !== null) navigate(getListPath({ status, q, page: lastPage }), { replace: true })
  }, [lastPage, status, q, navigate])

  const loading = !error && (data === null || lastPage !== null)
  const isEmpty = !loading && data?.content.length === 0
  const counts = lastData?.counts

  return (
    <>
      <div className='serviceAdmin-topbar serviceAdminMembers-topbar'>
        <h1 className='serviceAdmin-topbar__title'>회원</h1>
        <span className='serviceAdmin-topbar__note serviceAdminMembers-total'>
          {counts && `${formatCount(counts.all)}명`}
        </span>
        <div className='serviceAdminMembers-search'>
          <ServiceAdminIcon name='search' />
          <input
            type='search'
            className='serviceAdminMembers-search__input'
            placeholder='닉네임, 이메일로 찾기'
            aria-label='닉네임, 이메일로 찾기'
            maxLength={SEARCH_MAX_LENGTH}
            autoComplete='off'
            spellCheck={false}
            value={syncedInput.text}
            onChange={(e) => {
              const { value } = e.target
              const { isComposing } = e.nativeEvent
              setInput((prev) => changeSearchText(prev, value, isComposing))
            }}
            onCompositionStart={() => setInput(startComposition)}
            onCompositionEnd={(e) => {
              const { value } = e.currentTarget
              setInput((prev) => endComposition(prev, value))
            }}
          />
        </div>
      </div>

      <ServiceAdminTabs
        label='회원 상태'
        tabs={[
          { value: '', label: '전체', count: counts?.all },
          { value: 'LOCKED', label: '이용 정지', count: counts?.locked },
        ]}
        value={status}
        onChange={(next) =>
          navigate(getListPath({ status: next, q: toSearchQuery(syncedInput.committed), page: 1 }))
        }
      />

      {error && (
        <div className='serviceAdmin-message' role='alert'>
          <p>{error.message}</p>
          <button type='button' className='serviceAdmin-button' onClick={retry}>
            다시 시도
          </button>
        </div>
      )}
      {isEmpty && (
        <div className='serviceAdmin-message' role='status'>
          <p>{getEmptyMessage(query)}</p>
        </div>
      )}
      {!error && !isEmpty && (
        <table className='serviceAdmin-table serviceAdminMembers-table'>
          <thead>
            <tr>
              <th scope='col' className='serviceAdminMembers-col--name'>닉네임</th>
              <th scope='col'>이메일</th>
              <th scope='col' className='serviceAdminMembers-col--permission'>구글 폼 권한</th>
              <th scope='col' className='serviceAdminMembers-col--status'>상태</th>
              <th scope='col' className='serviceAdminMembers-col--active serviceAdmin-table__number'>
                진행 중 페이지
              </th>
              <th scope='col' className='serviceAdminMembers-col--total serviceAdmin-table__number'>
                전체 페이지
              </th>
              <th scope='col' className='serviceAdminMembers-col--date serviceAdmin-table__number'>가입일</th>
            </tr>
          </thead>
          <tbody aria-busy={loading}>
            {loading
              ? Array.from({ length: SKELETON_COUNT }, (_, index) => <SkeletonRow key={index} />)
              : data.content.map((member) => (
                  <MemberRow key={member.id} member={member} listSearch={search} />
                ))}
          </tbody>
        </table>
      )}
      {loading && (
        <span className='serviceAdmin-visuallyHidden' role='status'>
          회원 목록을 불러오는 중입니다
        </span>
      )}
      {!loading && !error && !isEmpty && (
        <ServiceAdminPagination
          data={data}
          unit='명'
          onChange={(next) => navigate(getListPath({ status, q, page: next }))}
        />
      )}
    </>
  )
}
