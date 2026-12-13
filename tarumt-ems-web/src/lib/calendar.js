/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.4 QR Code Ticket Generation
 * Purpose:  "Add to calendar" links for Google and Outlook.
 */

/**
 * "Add to calendar" links that open the calendar already filled in — the
 * person only presses Save. Google and Outlook links hold one entry each, so
 * a multi-session event gets one link per session; the .ics file (Apple
 * Calendar, desktop Outlook) still holds every session at once.
 *
 * Only event details go into the link — never the ticket's QR code or
 * anything about the attendee.
 */

/** 2026-12-15T02:00:00.000Z → 20261215T020000Z (Google's format) */
function compact(iso) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function entry(event, session, ticketUrl) {
  const multi = (event.schedules?.length ?? 0) > 1
  // Module 3 names a venue `venue_name` (older data: `name`); add the block when there is one.
  const location = event.venue ? [event.venue.venue_name ?? event.venue.name, event.venue.block_location].filter(Boolean).join(', ') : ''
  const description = (event.description ?? '').slice(0, 600)
  return {
    title: multi ? `${event.title}: ${session.session_title}` : event.title,
    start: session.start_datetime,
    end: session.end_datetime,
    location,
    details: `Your ticket: ${ticketUrl}\n\n${description}`,
  }
}

export function googleCalendarUrl(event, session, ticketUrl) {
  const e = entry(event, session, ticketUrl)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${compact(e.start)}/${compact(e.end)}`,
    details: e.details,
    location: e.location,
    ctz: 'Asia/Kuala_Lumpur',
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

/** Outlook on the web — the school's Microsoft 365 account. */
export function outlookCalendarUrl(event, session, ticketUrl) {
  const e = entry(event, session, ticketUrl)
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.title,
    startdt: new Date(e.start).toISOString(),
    enddt: new Date(e.end).toISOString(),
    body: e.details,
    location: e.location,
  })
  return `https://outlook.office.com/calendar/0/action/compose?${params}`
}
