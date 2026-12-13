/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

const LEGACY_TOKEN = 'tarumt_ems_token'
const NOTICE_KEY = 'tarumt_ems_session_notice'
const MARKER = 'ems_browser_session'
const SYNC_KEY = 'tarumt_ems_session_changed'
const AUTH_EVENT = 'ems-auth-changed'

// Old browser bearer sessions require a fresh login after this upgrade.
sessionStorage.removeItem(LEGACY_TOKEN)

function readMarker() {
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith(`${MARKER}=`))
  const value = cookie?.slice(MARKER.length + 1) || ''
  return /^\d+$/.test(value) ? value : null
}

let sessionId = readMarker()

function publish(broadcast = false) {
  window.dispatchEvent(new Event(AUTH_EVENT))
  if (broadcast) {
    try {
      localStorage.setItem(SYNC_KEY, `${Date.now()}-${Math.random()}`)
    } catch {
      /* Optional tab notification */
    }
  }
}

// Only the non-secret session identifier is readable in JavaScript.
export function getToken() {
  return sessionId
}

export function syncSession() {
  const current = readMarker()
  if (current === sessionId) return false
  if (!current && sessionId)
    sessionStorage.setItem(
      NOTICE_KEY,
      'Your session has ended. Please sign in again.',
    )
  if (current) sessionStorage.removeItem(NOTICE_KEY)
  sessionId = current
  publish()
  return true
}

export function setToken(id) {
  if (readMarker() !== id)
    throw new Error(
      'Browser cookies are unavailable. Enable cookies and sign in again.',
    )
  sessionId = id
  sessionStorage.removeItem(NOTICE_KEY)
  publish(true)
}

export function getSessionNotice() {
  return sessionStorage.getItem(NOTICE_KEY) || ''
}

export function removeToken(reason = '') {
  const current = readMarker()
  if (current && current !== sessionId) {
    syncSession()
    return
  }
  if (reason) sessionStorage.setItem(NOTICE_KEY, reason)
  else if (sessionId) sessionStorage.removeItem(NOTICE_KEY)
  document.cookie = `${MARKER}=; Max-Age=0; Path=/; SameSite=Strict${location.protocol === 'https:' ? '; Secure' : ''}`
  sessionId = null
  publish(true)
}

export function subscribeAuth(callback) {
  function onStorage(event) {
    if (event.key === SYNC_KEY) syncSession()
  }
  window.addEventListener(AUTH_EVENT, callback)
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', syncSession)
  document.addEventListener('visibilitychange', syncSession)
  return () => {
    window.removeEventListener(AUTH_EVENT, callback)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', syncSession)
    document.removeEventListener('visibilitychange', syncSession)
  }
}
