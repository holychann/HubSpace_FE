import { useState } from 'react'
import ServiceAdminModal from '../../../components/serviceAdmin/ServiceAdminModal'
import { closePage } from '../apis/serviceAdminApi'
import { isReasonValid, toReasonBody } from '../utils/memberActionForm'
import ReasonField from './ReasonField'
import { useMemberAction } from './useMemberAction'

export default function PageCloseModal({ page, onClose, onFinish }) {
  const [reason, setReason] = useState('')
  const { isProcessing, errorMessage, submit } = useMemberAction('close', onFinish)

  return (
    <ServiceAdminModal
      title='조회 페이지를 강제 종료할까요?'
      description={`'${page.title}'의 조회 링크가 바로 닫혀요. 지금은 다시 열 수 없어요.`}
      confirmText='강제 종료'
      processingText='종료하는 중...'
      tone='danger'
      canConfirm={isReasonValid(reason)}
      isProcessing={isProcessing}
      errorMessage={errorMessage}
      onConfirm={() => submit(() => closePage(page.id, toReasonBody({ reason })))}
      onClose={onClose}
    >
      <ReasonField
        value={reason}
        onChange={setReason}
        placeholder='예: 신고 접수 · 학교 사칭'
        disabled={isProcessing}
      />
    </ServiceAdminModal>
  )
}
