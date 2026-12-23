import { useEffect, useId, useRef, useState } from 'react'
import ServiceAdminModal from '../../../components/serviceAdmin/ServiceAdminModal'
import { withdrawMember } from '../apis/serviceAdminApi'
import { isReasonValid, isWithdrawEmailMatched, toWithdrawBody } from '../utils/memberActionForm'
import { formatCount, getMemberCallName } from '../utils/serviceAdminFormat'
import ReasonField from './ReasonField'
import { useMemberAction } from './useMemberAction'

// 탈퇴 처리는 되돌릴 수 없어, 지워질 것을 보여 주고 회원 이메일을 그대로 입력해야 버튼이 켜진다.
// member 는 열려 있는 동안 새로 읽은 값으로 바뀔 수 있다. 이메일이 다르다는 응답(ADMIN-422)을 받으면 onRefresh 로 다시 읽는다.
export default function MemberWithdrawModal({ member, onClose, onFinish, onRefresh }) {
  const emailId = useId()
  const emailHintId = useId()
  const [reason, setReason] = useState('')
  const [email, setEmail] = useState('')
  const { isProcessing, errorMessage, submit } = useMemberAction('withdraw', onFinish, onRefresh)

  // 새로 읽은 이메일이 다르면 확인 버튼이 꺼져 버튼에 있던 포커스가 사라진다. 다시 입력할 칸으로 옮긴다.
  const emailRef = useRef(null)
  const comparedEmailRef = useRef(member.email)
  useEffect(() => {
    if (member.email === comparedEmailRef.current) return
    comparedEmailRef.current = member.email
    // 그사이 다른 칸을 고치고 있으면 그대로 둔다.
    if (document.activeElement?.tagName !== 'INPUT') emailRef.current.select()
  }, [member.email])

  const summary = [
    ['계정과 구글 연결 정보', `회원 #${member.id}`],
    ['조회 페이지와 조회 링크', `${formatCount(member.totalPageCount)}개`],
    ['저장된 명단과 응답', `${formatCount(member.storedRowCount)}건`],
  ]

  return (
    <ServiceAdminModal
      title={`${getMemberCallName(member)}을 탈퇴 처리할까요?`}
      description='아래 내용이 모두 지워지고 되돌릴 수 없어요. 회원의 구글 드라이브에 있는 폼은 지우지 않아요.'
      confirmText='탈퇴 처리'
      processingText='탈퇴 처리하는 중...'
      tone='danger'
      canConfirm={isReasonValid(reason) && isWithdrawEmailMatched(email, member.email)}
      isProcessing={isProcessing}
      errorMessage={errorMessage}
      onConfirm={() => submit(() => withdrawMember(member.id, toWithdrawBody({ reason, email })))}
      onClose={onClose}
    >
      <dl className='serviceAdminModal-summary'>
        {summary.map(([label, value]) => (
          <div key={label} className='serviceAdminModal-summary__row'>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <ReasonField
        value={reason}
        onChange={setReason}
        placeholder='예: 본인 요청 · 이메일'
        disabled={isProcessing}
        multiline={false}
      />

      <div className='serviceAdminModal-field'>
        <label htmlFor={emailId} className='serviceAdminModal-field__label'>
          확인을 위해 회원 이메일을 입력해 주세요
        </label>
        <input
          ref={emailRef}
          id={emailId}
          type='text'
          inputMode='email'
          className='serviceAdminModal-field__control'
          placeholder={member.email ?? undefined}
          autoComplete='off'
          autoCapitalize='off'
          spellCheck={false}
          aria-describedby={member.email ? undefined : emailHintId}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isProcessing || !member.email}
        />
        {!member.email && (
          <p id={emailHintId} className='serviceAdminModal-field__hint'>
            이메일이 없는 회원이라 확인할 수 없어요. 이 화면에서는 탈퇴 처리할 수 없어요.
          </p>
        )}
      </div>
    </ServiceAdminModal>
  )
}
