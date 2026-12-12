/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Card for the next event/shift at the top of a list.
 */

import { Badge } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import { formatDateTime, formatTime, timeUntil } from '../lib/format'
import EventCover from './EventCover'

/**
 * The one thing coming up next, at the top of a list page: "My
 * registrations" (your next event) and "Staff events" (your next shift).
 * Shows the session, when it starts and how long until then, and the
 * page's main action for it.
 *
 * `session` is the session that matters now (lib/sessions.js); while it is
 * under way the card says so instead of counting down.
 */
export default function NextUpCard({ label, event, session, actions, children }) {
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now()
  const live = session && new Date(session.start_datetime).getTime() <= now && new Date(session.end_datetime).getTime() > now

  return (
    <section className="next-up mb-4" aria-label={label}>
      <EventCover event={event} variant="thumb" />
      <div className="next-up-body">
        <p className="next-up-label mb-1">
          {label}
          {session && (live
            ? <Badge bg="success" className="ms-2">Happening now</Badge>
            : <span className="next-up-when ms-2">{timeUntil(session.start_datetime)}</span>)}
        </p>
        <h2 className="h4 mb-1">
          <Link to={`/events/${event.id}`} className="link-light link-underline-opacity-0 link-underline-opacity-75-hover">{event.title}</Link>
        </h2>
        <p className="text-secondary mb-0">
          {session
            ? <>{session.session_title && `${session.session_title} · `}{formatDateTime(session.start_datetime)} – {formatTime(session.end_datetime)}</>
            : 'Date to be announced'}
        </p>
        {children}
      </div>
      {actions && <div className="next-up-actions">{actions}</div>}
    </section>
  )
}
