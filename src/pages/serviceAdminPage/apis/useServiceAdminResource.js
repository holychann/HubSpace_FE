import { useCallback, useEffect, useState } from 'react'
import { AuthSessionChangedError } from '../../../utils/authRefresh'
import { subscribeAuthRecovery } from '../../../utils/authStorage'
import { EMPTY_RESULT, failResult, succeedResult, viewResult } from '../utils/serviceAdminResource'

/**
 * 서비스 관리의 조회 하나를 맡는다. query 가 바뀌면 다시 부르고, 늦게 온 이전 응답은 버린다.
 * @param load  query 를 받아 data 를 돌려주는 함수. 컴포넌트 밖에 있어야 한다
 * @param query 값이 같으면 같은 참조여야 한다(문자열이나 useMemo). null 이면 부르지 않는다
 * @returns data 는 지금 query 의 응답, lastData 는 다음 응답이 올 때까지 남겨 둔 직전 응답이다.
 *          isRefreshing 은 보이는 내용을 둔 채 다시 부르는 중인지, refreshError 는 내용을 지킨 채 다시 부르다 실패한 오류다
 */
export const useServiceAdminResource = (load, query) => {
  const [result, setResult] = useState(EMPTY_RESULT)
  const [request, setRequest] = useState({ id: 0, keepsDataOnError: false })

  useEffect(() => {
    if (query === null) return undefined

    let active = true
    load(query).then(
      (data) => active && setResult(succeedResult({ query, request, data })),
      (error) => {
        // 로그인 세션이 바뀌어 버린 응답이다. ServiceAdminGate 가 이 화면을 걷으므로 아무것도 보이지 않는다.
        if (!active || error instanceof AuthSessionChangedError) return
        setResult((prev) => failResult(prev, { query, request, error }))
      },
    )
    return () => {
      active = false
    }
  }, [load, query, request])

  // 보이는 내용을 둔 채 다시 부른다. 조치 뒤와 새로고침에 쓴다. keepsDataOnError 면 실패해도 보이는 내용을 지킨다.
  const refresh = useCallback(
    ({ keepsDataOnError = false } = {}) => setRequest((prev) => ({ id: prev.id + 1, keepsDataOnError })),
    [],
  )
  // 실패한 뒤 불러오는 중부터 다시 보여 준다.
  const retry = useCallback(() => {
    setResult(EMPTY_RESULT)
    refresh()
  }, [refresh])

  const view = viewResult(result, { query, request })
  const { error } = view

  // 로그인 확인에 실패해 못 불러왔으면 인증이 복구될 때 다시 부른다.
  useEffect(() => (error ? subscribeAuthRecovery(retry) : undefined), [error, retry])

  return { ...view, refresh, retry }
}
