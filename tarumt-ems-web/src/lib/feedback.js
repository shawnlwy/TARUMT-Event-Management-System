/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Address of the Module 5 feedback page.
 */

/**
 * Where Module 5 (Feedback) takes an attendee's feedback for an event.
 * Module 5 owns that page; set VITE_FEEDBACK_URL once its route is agreed.
 * `{eventId}` is replaced. A full https:// address opens Module 5 wherever
 * it is hosted; a path stays inside this app.
 */
const TEMPLATE = import.meta.env.VITE_FEEDBACK_URL ?? '/events/{eventId}/feedback'

export function feedbackUrl(eventId) {
  return TEMPLATE.replace('{eventId}', encodeURIComponent(eventId))
}

export function isExternal(url) {
  return /^https?:\/\//i.test(url)
}
