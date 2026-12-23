import { useState } from 'react'
import ServiceAdminModal from '../../../components/serviceAdmin/ServiceAdminModal'
import { unlockMember } from '../apis/serviceAdminApi'
import { isReasonValid, toReasonBody } from '../utils/memberActionForm'
import { getMemberCallName } from '../utils/serviceAdminFormat'
import ReasonField from './ReasonField'
import { useMemberAction } from './useMemberAction'

export default function MemberUnlockModal({ member, onClose, onFinish }) {
  const [reason, setReason] = useState('')
  const { isProcessing, errorMessage, submit } = useMemberAction('unlock', onFinish)

  return (
    <ServiceAdminModal
      title={`${getMemberCallName(member)}의 이용 정지를 풀까요?`}
      description='다시 로그인하고 페이지를 만들 수 있어요. 강제 종료한 페이지는 다시 열리지 않아요.'
      confirmText='정지 해제'
      processingText='해제하는 중...'
      canConfirm={isReasonValid(reason)}
      isProcessing={isProcessing}
      errorMessage={errorMessage}
      onConfirm={() => submit(() => unlockMember(member.id, toReasonBody({ reason })))}
      onClose={onClose}
    >
      <ReasonField value={reason} onChange={setReason} placeholder='예: 소명 확인' disabled={isProcessing} />
    </ServiceAdminModal>
  )
}
