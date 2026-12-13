/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Picks the session a check-in desk is most likely serving now.
 */

/**
 * The session a check-in desk is most likely serving right now: the one
 * under way, otherwise the next one to start. Once every session has ended,
 * the last one.
 */
export function currentOrNextSession(schedules) {
  if (!schedules?.length) return null
  const sorted = [...schedules].sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime))
  const now = Date.now()
  return sorted.find((s) => new Date(s.end_datetime).getTime() > now) ?? sorted[sorted.length - 1]
}
