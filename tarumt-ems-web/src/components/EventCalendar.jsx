/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 * Purpose:  Month calendar of events with "time clash" marks.
 */

import { useMemo, useState } from 'react'
import { Badge, Button } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import { formatTime } from '../lib/format'

/**
 * Month calendar of the event list. Each session is placed on every
 * campus day it runs (Malaysia time), and sessions of events the viewer
 * holds a seat for are flagged when they overlap — the same rule as the
 * clash warning when registering (RegistrationService::clashesFor).
 * `events` are the ones shown (the list's filters applied); clashes are
 * looked for across `allEvents`, so a filter never hides one.
 */

/** 'YYYY-MM-DD' of a moment, in Malaysia time. */
function campusDay(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value))
  return ['year', 'month', 'day'].map((type) => parts.find((p) => p.type === type).value).join('-')
}

const dayKey = (year, monthIndex, day) =>
  `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Every session of these events, with its days and times. */
function sessionsOf(events) {
  return events.flatMap((event) => (event.calendar_sessions ?? []).map((session) => ({
    event,
    session,
    from: campusDay(session.start_datetime),
    to: campusDay(session.end_datetime),
    start: new Date(session.start_datetime).getTime(),
    end: new Date(session.end_datetime).getTime(),
  })))
}

export default function EventCalendar({ events, allEvents = events }) {
  const today = campusDay(new Date())
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [year, monthNumber] = month.split('-').map(Number)
  const leadingBlanks = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7 // weeks start on Monday
  const daysInMonth = new Date(year, monthNumber, 0).getDate()

  const sessions = useMemo(() => {
    const seated = sessionsOf(allEvents.filter((e) => e.my_status === 'registered'))
    // A clash: one of my seated sessions overlapping one of another event I hold a seat for.
    return sessionsOf(events).map((s) => ({
      ...s,
      clash: s.event.my_status === 'registered'
        && seated.some((o) => o.event.id !== s.event.id && o.start < s.end && s.start < o.end),
    }))
  }, [events, allEvents])

  const onDay = (key) => sessions.filter((s) => s.from <= key && s.to >= key)

  function move(delta) {
    const next = new Date(year, monthNumber - 1 + delta, 1)
    const key = dayKey(next.getFullYear(), next.getMonth(), 1)
    setMonth(key.slice(0, 7))
    setSelected(key)
  }

  const selectedSessions = onDay(selected)

  return (
    <section className="panel">
      <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
        <Button size="sm" variant="outline-light" aria-label="Previous month" onClick={() => move(-1)}>
          <i className="bi bi-chevron-left" aria-hidden="true" />
        </Button>
        <h2 className="h5 mb-0">
          {new Date(year, monthNumber - 1, 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}
        </h2>
        <Button size="sm" variant="outline-light" aria-label="Next month" onClick={() => move(1)}>
          <i className="bi bi-chevron-right" aria-hidden="true" />
        </Button>
      </div>

      <div className="ems-event-calendar">
        {WEEKDAYS.map((d) => <div key={d} className="text-center text-secondary small">{d}</div>)}
        {Array.from({ length: leadingBlanks }, (_, i) => <div key={`blank-${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const key = dayKey(year, monthNumber - 1, i + 1)
          const daySessions = onDay(key)
          const hasClash = daySessions.some((s) => s.clash)
          const label = `${key}, ${daySessions.length} session${daySessions.length === 1 ? '' : 's'}${hasClash ? ', time clash' : ''}`
          return (
            <button
              key={key}
              type="button"
              className={`btn ${selected === key ? 'btn-brand' : 'btn-outline-secondary'} p-1${key === today ? ' is-today' : ''}${hasClash ? ' has-clash' : ''}`}
              aria-pressed={selected === key}
              aria-label={label}
              onClick={() => setSelected(key)}
            >
              <span>{i + 1}</span>
              {daySessions.length > 0 && (
                <small className="d-block">
                  {daySessions.length} <i className={`bi ${hasClash ? 'bi-exclamation-triangle' : 'bi-calendar-event'}`} aria-hidden="true" />
                </small>
              )}
            </button>
          )
        })}
      </div>

      <h3 className="h6 mt-4">{selected} (Malaysia time)</h3>
      {selectedSessions.length === 0 && <p className="text-secondary mb-0">No events on this day.</p>}
      {selectedSessions.map(({ event, session, clash }) => (
        <div className="border-top border-secondary-subtle py-3" key={`${event.id}-${session.id}`}>
          <Link className="event-title-link fw-semibold" to={`/events/${event.id}`}>{event.title}</Link>
          {session.session_title && <span className="text-secondary"> · {session.session_title}</span>}
          <div className="small text-secondary">
            {formatTime(session.start_datetime)} – {formatTime(session.end_datetime)}
          </div>
          <div className="d-flex flex-wrap gap-1 mt-1">
            {event.my_status && <Badge bg="secondary">{event.my_status}</Badge>}
            {clash && <Badge bg="warning" text="dark">Time clash with another of your events</Badge>}
          </div>
        </div>
      ))}
    </section>
  )
}
