/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Axios client every page uses to call the Module 4 API.
 */

import axios from 'axios'

// Laravel API base. Sanctum's SPA (cookie) auth requires withCredentials so
// the session + XSRF-TOKEN cookies are sent on every request, and
// `xsrfCookieName`/`xsrfHeaderName` tell axios how to echo the XSRF-TOKEN
// cookie back as the X-XSRF-TOKEN header Laravel's CSRF middleware expects.
// Same origin by default: the Vite dev server forwards /api and /sanctum to
// Laravel (vite.config.js), so the app works unchanged from a phone on the
// LAN. Set VITE_API_URL only to talk to an API on another origin.
export const API_BASE = import.meta.env.VITE_API_URL ?? ''

const client = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  // axios 1.6+ only auto-attaches the XSRF header for same-origin requests
  // unless told otherwise — the Vite dev server (:5173) and the Laravel API
  // (:8000) are same-site but different origins, so this has to be explicit.
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: { Accept: 'application/json' },
})

/** Must be called once before the first state-changing request (login, register, etc). */
export function bootstrapCsrfCookie() {
  return client.get('/sanctum/csrf-cookie')
}

// A suspended/deactivated account is refused by Module 1's
// EnsureAccountIsActive with 403 "Your account is not active." on every
// request. That message tells it apart from an ordinary permission error, so
// the stale "logged in" state can be cleared everywhere at once without each
// page special-casing it. AuthContext listens for this event.
const ACCOUNT_INACTIVE = 'Your account is not active.'

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 403 && err.response.data?.message === ACCOUNT_INACTIVE) {
      window.dispatchEvent(
        new CustomEvent('account-locked', { detail: err.response.data?.message }),
      )
    }
    return Promise.reject(err)
  },
)

export default client
