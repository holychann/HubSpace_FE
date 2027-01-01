import { CREATE_TIMEOUT_MESSAGE, FORM_CREATE_TIMEOUT_MS } from '../../../apis/requestTimeout'
import { apiPostPrivate } from '../../../utils/ApiUtil'
import { invalidateEventListCache } from '../../../utils/eventListCache'
import { submitFormEvent } from '../utils/formEventCreate'

export const GOOGLE_PERMISSION_REQUIRED_CODE = 'GOOGLE-403'

export const createFormEvent = async ({ eventTitle, searchColumns, searchPlaceholders }) => {
  const payload = {
    eventTitle,
    searchColumns,
    searchPlaceholders,
    eventType: 'FORM',
  }

  return submitFormEvent({
    send: () =>
      apiPostPrivate('/v1/events/form', payload, {
        timeout: FORM_CREATE_TIMEOUT_MS,
        timeoutErrorMessage: CREATE_TIMEOUT_MESSAGE,
      }),
    invalidateCache: invalidateEventListCache,
  })
}
