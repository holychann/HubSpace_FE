import { useState } from 'react'
import ServiceAdminModal from '../../../components/serviceAdmin/ServiceAdminModal'
import { lockMember } from '../apis/serviceAdminApi'
import { isReasonValid, toReasonBody } from '../utils/memberActionForm'
import { formatCount, getMemberCallName } from '../utils/serviceAdminFormat'
import ReasonField from './ReasonField'
import { useMemberAction } from './useMemberAction'

export default function MemberLockModal({ member, onClose, onFinish }) {
  const [reason, setReason] = useState('')
  const { isProcessing, errorMessage, submit } = useMemberAction('lock', onFinish)

  return (
    <ServiceAdminModal
      title={`${getMemberCallName(member)}의 이용을 정지할까요?`}
      description={`로그인과 새 페이지 만들기가 막혀요. 이미 공유한 조회 페이지 ${formatCount(member.activePageCount)}개는 그대로 열려 있어요.`}
      confirmText='이용 정지'
      processingText='정지하는 중...'
      canConfirm={isReasonValid(reason)}
      isProcessing={isProcessing}
      errorMessage={errorMessage}
      onConfirm={() => submit(() => lockMember(member.id, toReasonBody({ reason })))}
      onClose={onClose}
    >
      <ReasonField value={reason} onChange={setReason} placeholder='예: 약관 위반' disabled={isProcessing} />
    </ServiceAdminModal>
  )
}
