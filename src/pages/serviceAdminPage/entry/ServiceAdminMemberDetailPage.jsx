import { useId, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import ServiceAdminIcon from '../../../components/serviceAdmin/ServiceAdminIcon'
import ServiceAdminLogTable from '../../../components/serviceAdmin/ServiceAdminLogTable'
import Skeleton from '../../../components/skeleton/Skeleton'
import { fetchMember } from '../apis/serviceAdminApi'
import { useServiceAdminResource } from '../apis/useServiceAdminResource'
import MemberLockModal from '../component/MemberLockModal'
import MemberPageTable from '../component/MemberPageTable'
import MemberStatus from '../component/MemberStatus'
import MemberUnlockModal from '../component/MemberUnlockModal'
import MemberWithdrawModal from '../component/MemberWithdrawModal'
import {
  formatCount,
  formatDate,
  getHiddenPageCount,
  getMemberName,
  getPermissionLabel,
} from '../utils/serviceAdminFormat'
import './ServiceAdminMemberDetailPage.css'

// 숫자가 아닌 주소로 부르면 서버가 400 을 준다. 부르지 않고 찾을 수 없다고 안내한다.
const MEMBER_ID = /^[0-9]{1,19}$/

const ACTION_MODALS = {
  lock: MemberLockModal,
  unlock: MemberUnlockModal,
  withdraw: MemberWithdrawModal,
}

// 누를 수 없는 조치가 있을 때 이유를 알린다.
const getNotice = ({ isAdmin, withdrawInProgress }) => {
  if (isAdmin) return '관리자 계정은 이용 정지하거나 탈퇴 처리할 수 없어요.'
  if (withdrawInProgress) {
    return '탈퇴 처리가 끝나지 않았어요. 탈퇴 처리를 다시 시도해 끝내 주세요. 그때까지는 정지를 풀 수 없어요.'
  }
  return null
}

function InfoRow({ label, children }) {
  return (
    <div className='memberDetail-info__row'>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// 한 줄에 안 들어가면 '@' 앞에서 먼저 줄을 바꾼다.
function EmailText({ email }) {
  const at = email.lastIndexOf('@')
  if (at < 1) return email
  return (
    <>
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </>
  )
}

function MemberInfo({ member }) {
  const handleCopyEmail = () => {
    navigator.clipboard
      .writeText(member.email)
      .then(() => toast.success('이메일을 복사했어요.'))
      .catch(() => toast.error('이메일을 복사하지 못했어요.'))
  }

  return (
    <dl className='memberDetail-info'>
      <InfoRow label='이메일'>
        <span className='memberDetail-email'>{member.email ? <EmailText email={member.email} /> : '-'}</span>
        {member.email && (
          <button type='button' className='memberDetail-copy' aria-label='이메일 복사' onClick={handleCopyEmail}>
            <ServiceAdminIcon name='copy' size={14} />
          </button>
        )}
      </InfoRow>
      <InfoRow label='가입일'>{formatDate(member.createdAt)}</InfoRow>
      <InfoRow label='구글 폼 권한'>{getPermissionLabel(member.googleFormPermission)}</InfoRow>
      <InfoRow label='회원 번호'>#{member.id}</InfoRow>
    </dl>
  )
}

function MemberDetailSkeleton() {
  return (
    <div className='memberDetail-body' role='status'>
      <span className='serviceAdmin-visuallyHidden'>회원 정보를 불러오는 중입니다</span>
      <div className='memberDetail-heading'>
        <Skeleton width={48} height={18} />
        <Skeleton width={160} height={28} />
      </div>
      <div className='memberDetail-info'>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className='memberDetail-info__row'>
            <Skeleton width='70%' height={14} />
          </div>
        ))}
      </div>
      <div className='memberDetail-sections'>
        <Skeleton width={140} height={18} />
        <Skeleton height={120} />
      </div>
    </div>
  )
}

function MemberDetail({ member, noticeId }) {
  const notice = getNotice(member)
  const hiddenPageCount = getHiddenPageCount(member)

  return (
    <div className='memberDetail-body'>
      <div className='memberDetail-heading'>
        <MemberStatus status={member.status} />
        <h1 className='memberDetail-heading__name'>{getMemberName(member)}</h1>
        {notice && (
          <p id={noticeId} className='memberDetail-notice'>
            {notice}
          </p>
        )}
      </div>

      <MemberInfo member={member} />

      <div className='memberDetail-sections'>
        <section className='memberDetail-section'>
          <h2 className='memberDetail-section__title'>만든 조회 페이지 {formatCount(member.totalPageCount)}</h2>
          {member.pages.length > 0 ? (
            <MemberPageTable pages={member.pages} />
          ) : (
            <p className='memberDetail-section__note'>만든 조회 페이지가 없어요.</p>
          )}
          {hiddenPageCount > 0 && (
            <p className='memberDetail-section__note'>외 {formatCount(hiddenPageCount)}개</p>
          )}
        </section>
        <section className='memberDetail-section'>
          <h2 className='memberDetail-section__title'>작업 기록</h2>
          {member.logs.length > 0 ? (
            <ServiceAdminLogTable logs={member.logs} showTarget={false} />
          ) : (
            <p className='memberDetail-section__note'>이 회원에게 한 작업이 없어요.</p>
          )}
        </section>
      </div>
    </div>
  )
}

// 회원 상세 (/admin/members/:id, Figma 817:5335)
export default function ServiceAdminMemberDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const noticeId = useId()
  // 목록에서 들어왔으면 보던 탭·검색어·페이지로 돌아간다.
  const listPath = `/admin/members${location.state?.listSearch ?? ''}`

  const isValidId = MEMBER_ID.test(id)
  const { data: member, error, isRefreshing, refresh, retry } = useServiceAdminResource(
    fetchMember,
    isValidId ? id : null,
  )
  const [openedAction, setOpenedAction] = useState(null)

  const isNotFound = !isValidId || error?.code === 'USER-404'
  const isLocked = member?.status === 'LOCKED'
  const ActionModal = ACTION_MODALS[openedAction]

  // 조치 뒤 상세를 새로 읽는 동안은 이전 상태의 조치를 다시 열 수 없게 한다.
  const handleOpen = (action) => {
    if (!isRefreshing) setOpenedAction(action)
  }

  const handleFinish = (next) => {
    setOpenedAction(null)
    // 탈퇴한 회원의 주소가 뒤로 가기에 남지 않게 바꿔 쓴다.
    if (next === 'list') navigate(listPath, { replace: true })
    else refresh()
  }

  return (
    <div className='memberDetail'>
      <div className='serviceAdmin-topbar'>
        <Link to={listPath} className='memberDetail-back'>
          <ServiceAdminIcon name='chevron-left' />
          회원
        </Link>
      </div>

      {member && (
        <div className='memberDetail-actions'>
          {/* 정지와 해제는 한 버튼이다. 조치 뒤에도 버튼이 남아 있어 포커스가 돌아온다.
              새로 읽는 동안 disabled 를 쓰면 돌아온 포커스가 사라지므로 aria-disabled 로 막는다. */}
          <button
            type='button'
            className='serviceAdmin-button'
            disabled={isLocked ? member.withdrawInProgress : member.isAdmin}
            aria-disabled={isRefreshing}
            aria-describedby={noticeId}
            onClick={() => handleOpen(isLocked ? 'unlock' : 'lock')}
          >
            {isLocked ? '정지 해제' : '이용 정지'}
          </button>
          <button
            type='button'
            className='serviceAdmin-button serviceAdmin-button--danger'
            disabled={member.isAdmin}
            aria-disabled={isRefreshing}
            aria-describedby={noticeId}
            onClick={() => handleOpen('withdraw')}
          >
            탈퇴 처리
          </button>
        </div>
      )}

      {isNotFound ? (
        <div className='serviceAdmin-message memberDetail-message' role='alert'>
          <p>회원을 찾을 수 없어요. 탈퇴했거나 주소가 잘못됐을 수 있어요.</p>
          <Link to={listPath} className='serviceAdmin-button'>
            회원 목록으로
          </Link>
        </div>
      ) : error ? (
        <div className='serviceAdmin-message memberDetail-message' role='alert'>
          <p>{error.message}</p>
          <button type='button' className='serviceAdmin-button' onClick={retry}>
            다시 시도
          </button>
        </div>
      ) : member ? (
        <MemberDetail member={member} noticeId={noticeId} />
      ) : (
        <MemberDetailSkeleton />
      )}

      {member && ActionModal && (
        <ActionModal
          member={member}
          onClose={() => setOpenedAction(null)}
          onFinish={handleFinish}
          onRefresh={() => refresh({ keepsDataOnError: true })}
        />
      )}
    </div>
  )
}
