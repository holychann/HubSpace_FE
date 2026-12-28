// Google 권한을 허용하러 갔다가 하던 화면으로 돌아오는 일. 시트를 쓰는 화면이 함께 쓴다.
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { consumeGoogleConsentDraft, saveGoogleConsentRequest } from './googleConsentStorage'
import { SHEET_CREATE_COPY, SHEET_READ_ERROR_COPY } from './sheetCopy'

/**
 * @param {object} draft 돌아왔을 때 되살릴 입력값
 * @param {string} returnPath 돌아올 화면의 경로. googleConsentStorage.js 의 목록에 있어야 한다
 */
export const requestGoogleConsent = (draft, returnPath) => {
  saveGoogleConsentRequest(draft, returnPath)
  window.location.href = `${import.meta.env.VITE_SERVER_DOMAIN}/oauth2/authorization/google?reauthorize=true`
}

/** returnPath 의 화면이 부른다. 허용하고 돌아왔는지 알리고, 적어 둔 입력값과 주소의 쿼리를 지운다. */
export const useGoogleConsentReturn = (returnPath) => {
  const { search } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    // 되살린 입력값이 다음에 이 화면을 열 때 또 들어가지 않게 지운다.
    consumeGoogleConsentDraft(returnPath)

    const consentStatus = new URLSearchParams(search).get('googleConsent')
    if (consentStatus === 'success') toast.success(SHEET_CREATE_COPY.permissionConfirmed)
    else if (consentStatus === 'denied') toast.error(SHEET_READ_ERROR_COPY.permission)
    else return
    navigate(returnPath, { replace: true })
  }, [returnPath, search, navigate])
}
