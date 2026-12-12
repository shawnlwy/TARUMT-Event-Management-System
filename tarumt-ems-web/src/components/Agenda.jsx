/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.4 QR Code Ticket Generation
 * Purpose:  Session schedule of an event, grouped by day.
 */

import { useEffect, useState } from 'react'
import { formatTime } from '../lib/format'

const TZ = 'Asia/Kuala_Lumpur'

function dayKey(value) {
  return new Date(value).toLocaleDateString('en-CA', { timeZone: TZ }) // YYYY-MM-DD in KL time
}

function dayHeading(value) {
  return new Date(value).toLocaleDateString('en-MY', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })
}

function duration(start, end) {
  const minutes = Math.round((new Date(end) - new Date(start)) / 60000)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ')
}

/**
 * The event's programme, the way a printed agenda reads: grouped by day,
 * times down the left, a rail joining the sessions, and the session
 * happening right now marked live. Optional per-session attendance marks
 * for an attendee looking at their own ticket.
 */
export default function Agenda({ sessions, attendedIds }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(id)
  }, [])

  if (!sessions?.length) {
    return <p className="text-secondary">The organiser hasn't published the schedule yet.</p>
  }

  const days = []
  for (const s of sessions) {
    const key = dayKey(s.start_datetime)
    const day = days.find((d) => d.key === key)
    if (day) day.sessions.push(s)
    else days.push({ key, heading: dayHeading(s.start_datetime), sessions: [s] })
  }

  return (
    <div className="agenda">
      {days.map((day, dayIndex) => (
        <section key={day.key} className="agenda-day">
          <h3 className="agenda-day-heading">
            {days.length > 1 && <span className="agenda-day-index">Day {dayIndex + 1}</span>}
            {day.heading}
          </h3>
          <ol className="agenda-list">
            {day.sessions.map((s) => {
              const start = new Date(s.start_datetime).getTime()
              const end = new Date(s.end_datetime).getTime()
              const state = now >= end ? 'ended' : now >= start ? 'live' : 'upcoming'
              const attended = attendedIds?.has(s.id)
              return (
                <li key={s.id} className={`agenda-item ${state}`}>
                  <div className="agenda-time">
                    <span className="agenda-start">{formatTime(s.start_datetime)}</span>
                    <span className="agenda-end">{formatTime(s.end_datetime)}</span>
                  </div>
                  <div className="agenda-marker" aria-hidden="true" />
                  <div className="agenda-body">
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span className="agenda-title">{s.session_title}</span>
                      {state === 'live' && <span className="agenda-live"><span className="live-dot" /> Happening now</span>}
                      {state === 'ended' && <span className="small text-secondary">Ended</span>}
                      {attendedIds && (
                        <span className={`stamp ${attended ? '' : 'pending'}`}>
                          <i className={`bi ${attended ? 'bi-check-lg' : 'bi-clock'}`} /> {attended ? 'Checked in' : 'Not yet'}
                        </span>
                      )}
                    </div>
                    <span className="small text-secondary">{duration(s.start_datetime, s.end_datetime)}</span>
                    {s.notes && <p className="small text-secondary mb-0 mt-1">{s.notes}</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
