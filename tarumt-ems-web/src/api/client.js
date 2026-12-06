import axios from 'axios'

// Laravel API base. Sanctum's SPA (cookie) auth requires withCredentials so
// the session + XSRF-TOKEN cookies are sent on every request, and
// `xsrfCookieName`/`xsrfHeaderName` tell axios how to echo the XSRF-TOKEN
// cookie back as the X-XSRF-TOKEN header Laravel's CSRF middleware expects.
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8000',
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

export default client
