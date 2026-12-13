/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Which roles can use which pages.
 */

/**
 * Who can use which side of the module — the same split the API enforces
 * with its `role:` route middleware (routes/api.php). The frontend uses it
 * to show each account only the pages it can actually use; the API is still
 * what stops a request (and decides per event: your own event, or one you
 * were approved to help run).
 *
 * The three roles come from Module 1 (Account Management):
 *
 *   member           → attend (register, my registrations, tickets), and
 *                      apply to help run an event; once that event's
 *                      organizer approves, check attendees in there
 *   organizer        → attend other people's events + run their own
 *                      (participants, capacity, check-in, reports, staff)
 *   admin            → oversee every event read-only, never attend
 */
export const ATTENDEE_ROLES = ['member', 'organizer']
/** Can open an event's reports and its event list (organizer: own events; admin: all, read-only). */
export const MANAGER_ROLES = ['organizer', 'admin']
/** Can open an event's participant list (member: only events they were approved to help run). */
export const DOOR_ROLES = ['organizer', 'admin', 'member']
/** Can check people in (organizer: own events; member: events they were approved to help run). */
export const RUNNER_ROLES = ['organizer', 'member']
/** Can apply to help run other people's events (Event Staff). */
export const HELPER_ROLES = ['member']

export function roleOf(user) {
  return user?.role?.name ?? null
}

export function canAttend(user) {
  return ATTENDEE_ROLES.includes(roleOf(user))
}

export function canManage(user) {
  return MANAGER_ROLES.includes(roleOf(user))
}

export function canHelpRun(user) {
  return HELPER_ROLES.includes(roleOf(user))
}

/** Where an account lands after signing in, or when it opens a page it can't use. */
export const ADMIN_DASHBOARD_PATH = '/admin/dashboard'

export function homeFor(user) {
  const role = roleOf(user)
  if (role === 'admin') return ADMIN_DASHBOARD_PATH
  if (role === 'organizer') return '/organizer/events'
  return '/events'
}
