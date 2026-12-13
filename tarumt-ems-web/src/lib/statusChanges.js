/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Remembers what the user last saw to detect changes.
 */

/**
 * "What changed since you last looked" for attendees and event staff.
 *
 * Emails are the official notice, but they only reach someone who opens
 * their inbox. This keeps, per account and in this browser, the last
 * status the person saw for each registration and staff application, and
 * compares it with what the API says now. Nothing is stored on the server.
 *
 * Only changes someone else made are reported — a seat freed up, the
 * organiser removed them, the event was called off, a staff application
 * was decided — plus one next step: feedback is open for an event they
 * attended (Module 5). What the person did themselves (cancelling, withdrawing) is
 * recorded with markSeen() at that moment so it never comes back as news.
 */

import { feedbackUrl } from './feedback'

const keyFor = (userId) => `m4-seen:${userId}`

function load(userId) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(userId))) ?? null
  } catch {
    return null
  }
}

function save(userId, snapshot) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(snapshot))
  } catch {
    // storage full or disabled — notices simply won't persist
  }
}

const empty = () => ({ reg: {}, staff: {}, fb: {} })

function regState(r) {
  return { s: r.status, e: r.event?.status }
}

/**
 * Compare the API's current lists with what was last seen.
 * Returns the notices to show; anything new (never seen before) is
 * recorded silently, so a fresh registration isn't "news".
 */
export function diffStatuses(userId, registrations = [], staffApplications = []) {
  const first = load(userId) === null
  const seen = load(userId) ?? empty()
  const notices = []

  seen.fb ??= {}
  for (const r of registrations) {
    // Not a change but a next step: feedback is open for an event they
    // attended. Shown until they open it or dismiss it, first visit included.
    // Links straight to Module 5's feedback form, like the ticket's button.
    if (r.feedback?.available && !r.feedback.submitted && !seen.fb[r.id]) {
      notices.push({ key: `fb:${r.id}`, kind: 'fb', id: r.id, state: true, variant: 'info', icon: 'bi-chat-square-text', text: `${r.event?.title ?? 'Your event'} is over. Tell the organiser how it went.`, link: feedbackUrl(r.event_id), linkLabel: 'Give feedback' })
    }

    const before = seen.reg[r.id]
    const now = regState(r)
    if (!before || first) {
      seen.reg[r.id] = now
      continue
    }
    const title = r.event?.title ?? 'an event'
    const link = `/my/registrations/${r.id}`
    if (before.e !== 'cancelled' && now.e === 'cancelled' && now.s !== 'cancelled') {
      notices.push({ key: `reg:${r.id}`, kind: 'reg', id: r.id, state: now, variant: 'warning', icon: 'bi-calendar-x', text: `${title} has been cancelled by its organiser.`, link, linkLabel: 'View registration' })
    } else if (before.s === 'waitlisted' && now.s === 'registered') {
      notices.push({ key: `reg:${r.id}`, kind: 'reg', id: r.id, state: now, variant: 'success', icon: 'bi-ticket-perforated', text: `A seat freed up: you're now confirmed for ${title}.`, link, linkLabel: 'View ticket' })
    } else if (before.s !== 'cancelled' && now.s === 'cancelled') {
      notices.push({ key: `reg:${r.id}`, kind: 'reg', id: r.id, state: now, variant: 'warning', icon: 'bi-person-dash', text: `The organiser removed your registration for ${title}.`, link, linkLabel: 'View details' })
    } else if (before.s !== now.s || before.e !== now.e) {
      seen.reg[r.id] = now // a change that isn't news (e.g. re-registered)
    }
  }

  for (const a of staffApplications) {
    const eventId = a.event?.id ?? a.event_id
    const before = seen.staff[eventId]
    if (!before || first) {
      seen.staff[eventId] = a.status
      continue
    }
    const title = a.event?.title ?? 'an event'
    const base = { key: `staff:${eventId}`, kind: 'staff', id: eventId, state: a.status }
    if (before === 'pending' && a.status === 'approved') {
      notices.push({ ...base, variant: 'success', icon: 'bi-person-check', text: `You're approved as event staff for ${title}. You can check people in there now.`, link: '/staff/events', linkLabel: 'Open staff events' })
    } else if (before === 'pending' && a.status === 'rejected') {
      notices.push({ ...base, variant: 'secondary', icon: 'bi-person-x', text: `Your staff application for ${title} was declined.`, link: `/events/${eventId}`, linkLabel: 'View event' })
    } else if (before === 'approved' && a.status === 'revoked') {
      notices.push({ ...base, variant: 'warning', icon: 'bi-person-dash', text: `The organiser removed you from the staff of ${title}.`, link: `/events/${eventId}`, linkLabel: 'View event' })
    } else if (before !== a.status) {
      seen.staff[eventId] = a.status
    }
  }

  save(userId, seen)
  return notices
}

/** The person has read these notices: remember their current state. */
export function acknowledge(userId, notices) {
  const seen = load(userId) ?? empty()
  for (const n of notices) {
    if (n.kind === 'reg') seen.reg[n.id] = n.state
    else if (n.kind === 'fb') (seen.fb ??= {})[n.id] = true
    else seen.staff[n.id] = n.state
  }
  save(userId, seen)
}

/**
 * Record a change the person made themselves, so it isn't reported back
 * to them as news. `kind` is 'reg' (by registration id) or 'staff' (by
 * event id).
 */
export function markSeen(userId, kind, id, status) {
  const seen = load(userId)
  if (!seen) return
  if (kind === 'reg') seen.reg[id] = { ...(seen.reg[id] ?? {}), s: status }
  else seen.staff[id] = status
  save(userId, seen)
}
