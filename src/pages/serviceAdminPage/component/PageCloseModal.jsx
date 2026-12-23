import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import ServiceAdminModal from '../../../components/serviceAdmin/ServiceAdminModal'
import { closePage } from '../apis/serviceAdminApi'
import { isReasonValid, toReasonBody } from '../utils/memberActionForm'
import ReasonField from './ReasonField'
import { useMemberAction } from './useMemberAction'

export default function PageCloseModal({ page, onClose, onFinish }) {
  const [reason, setReason] = useState('')
  const { isProcessing, errorMessage, submit } = useMemberAction('close', onFinish)
  // 동기화 이상이던 페이지면 메뉴의 개수가 준다. 기다리다 화면을 떠나도 메뉴는 남아 있어 onFinish 에 맡기지 않는다.
  const { refreshIssueCount } = useOutletContext()
  const send = () => closePage(page.id, toReasonBody({ reason })).finally(refreshIssueCount)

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
      onConfirm={() => submit(send)}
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
