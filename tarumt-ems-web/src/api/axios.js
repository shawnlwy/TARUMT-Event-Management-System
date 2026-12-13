/**
 * Contributors: TAN LI JUN
 */

import axios from 'axios'
import { getToken, removeToken, syncSession } from '../utils/authStorage'

const publicPaths = [
  '/login',
  '/mfa/email/resend',
  '/mfa/email/verify',
  '/mfa/complete',
  '/register',
  '/register/resend',
  '/register/verify',
  '/password/forgot',
  '/password/verify',
  '/password/reset',
]
const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: { Accept: 'application/json', 'X-EMS-Browser': '1' },
})

api.interceptors.request.use((config) => {
  const previous = getToken()
  const changed = syncSession()
  if (changed && previous && !publicPaths.includes(config.url)) {
    throw new axios.CanceledError('Browser session changed.')
  }
  const session = getToken()
  if (session && !publicPaths.includes(config.url))
    config.headers['X-EMS-Session'] = session
  return config
})

api.interceptors.response.use(
  (response) => {
    const requested = response.config?.headers?.['X-EMS-Session']
    if (
      requested &&
      !['/logout', '/password/change/verify'].includes(response.config.url)
    ) {
      syncSession()
      if (requested !== getToken())
        throw new axios.CanceledError('Browser session changed.')
    }
    return response
  },
  (error) => {
    syncSession()
    const session = getToken()
    const requested = error.config?.headers?.['X-EMS-Session']
    const status = error.response?.status
    const path = error.config?.url
    if (requested && requested !== session)
      return Promise.reject(new axios.CanceledError('Browser session changed.'))
    if (
      status === 409 &&
      error.response?.data?.message === 'Browser session has changed.'
    ) {
      syncSession()
      return Promise.reject(new axios.CanceledError('Browser session changed.'))
    }
    if (session && requested === session && !publicPaths.includes(path)) {
      if (status === 401)
        removeToken(
          path === '/logout'
            ? ''
            : 'Your session has expired. Please sign in again.',
        )
      else if (
        status === 403 &&
        error.response?.data?.message === 'Your account is not active.'
      ) {
        removeToken(
          'Your account is not active. Please contact an administrator.',
        )
      }
    }
    return Promise.reject(error)
  },
)

export default api
