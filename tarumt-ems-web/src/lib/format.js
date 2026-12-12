/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Date/time formatting in Malaysia time.
 */

// TAR UMT is a Malaysian campus — every date is shown in Malaysia time,
// whatever timezone the viewer's laptop happens to be set to.
const TZ = 'Asia/Kuala_Lumpur'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export function formatDate(value) {
  if (!value) return null
  return new Date(value).toLocaleDateString('en-MY', {
    timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

export function formatTime(value) {
  if (!value) return null
  return new Date(value).toLocaleTimeString('en-MY', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
}

export function formatDateTime(value) {
  if (!value) return null
  return `${formatDate(value)}, ${formatTime(value)}`
}

/** Month/day parts for the torn-calendar date block, in Malaysia time. */
export function dateParts(value) {
  if (!value) return null
  const parts = new Intl.DateTimeFormat('en-MY', { timeZone: TZ, month: 'numeric', day: 'numeric' })
    .formatToParts(new Date(value))
  const month = Number(parts.find((p) => p.type === 'month').value) - 1
  const day = parts.find((p) => p.type === 'day').value
  return { month: MONTHS[month], day: day.padStart(2, '0') }
}

export function timeAgo(value) {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return formatDateTime(value)
}

/** "in 3 days", "in 5 h", "in 20 min" — how long until a session starts. */
export function timeUntil(value) {
  const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60000)
  if (minutes <= 0) return 'now'
  if (minutes < 60) return `in ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `in ${hours} h`
  const days = Math.round(hours / 24)
  return days === 1 ? 'tomorrow' : `in ${days} days`
}
