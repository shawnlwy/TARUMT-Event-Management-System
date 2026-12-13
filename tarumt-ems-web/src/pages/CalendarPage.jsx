/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import EventPartialDetail from '../components/EventPartialDetail'
import { formatDate, formatTime } from '../lib/format'

function currentMonth() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit',
  })
  const parts = formatter.formatToParts(new Date())
  const year = parts.find((part) => part.type === 'year').value
  const month = parts.find((part) => part.type === 'month').value
  const days = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()
  return { start_date: year + '-' + month + '-01', end_date: year + '-' + month + '-' + days }
}

export default function CalendarPage({ notify }) {
  const [range, setRange] = useState(currentMonth)
  const [filters, setFilters] = useState(range)
  const [dates, setDates] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null) // { event, sessions } for the partial detail view

  useEffect(() => {
    const controller = new AbortController()
    api.get('/events/calendar', { params: filters, signal: controller.signal })
      .then(({ data }) => setDates(data.dates))
      .catch((err) => {
        if (!controller.signal.aborted) {
          setDates(null)
          notify(getErrorMessage(err, 'Failed to load schedule.'), 'error')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [filters, notify])

  function applyRange(next) {
    setLoading(true)
    setRange(next)
    setFilters({ ...next })
  }

  return (
    <main className="venue-module organizer-calendar">
      <PageHeader title="Schedule Explorer" subtitle="Browse approved and published campus events by session date."
        actions={<Link className="venue-overview-link" to="/organizer/events">Back to My Events</Link>} />
      <form className="directory venue-filter-panel" aria-label="Schedule Filters" onSubmit={(event) => {
        event.preventDefault()
        applyRange(range)
      }}>
        <div className="fields filters organizer-calendar-filters">
          <label>Start Date<input type="date" required value={range.start_date}
            onChange={(event) => setRange({ ...range, start_date: event.target.value })} /></label>
          <label>End Date<input type="date" min={range.start_date || undefined} required value={range.end_date}
            onChange={(event) => setRange({ ...range, end_date: event.target.value })} /></label>
          <button className="subtle" type="button" onClick={() => applyRange(currentMonth())}>This Month</button>
          <button className="primary" type="submit">Explore Range</button>
        </div>
      </form>
      {loading ? <p className="list-message" role="status">Loading schedule…</p> : dates === null
        ? <p className="list-message">Schedule could not be loaded.</p>
        : Object.keys(dates).length === 0 ? <p className="list-message">No events in this date range.</p>
        : Object.keys(dates).sort().map((day) => (
          <section className="directory organizer-schedule-day" key={day} aria-label={day}>
            <div className="section-heading"><h2>{formatDate(day + 'T00:00:00+08:00')}</h2></div>
            <div className="table-wrap"><table className="venue-table organizer-schedule-table">
              <colgroup><col className="schedule-time-col" /><col className="schedule-event-col" />
                <col className="schedule-organizer-col" /><col className="schedule-status-col" /></colgroup>
              <thead><tr><th scope="col">Time</th><th scope="col">Event &amp; Session</th><th scope="col">Organizer</th><th scope="col">Status</th></tr></thead>
              <tbody>{dates[day].flatMap(({ event, sessions }) => sessions.map((session) => ({ event, session })))
                .sort((a, b) => a.session.start_datetime.localeCompare(b.session.start_datetime))
                .map(({ event, session }) => <tr key={session.id}>
                  <td>{formatTime(session.start_datetime)} – {formatTime(session.end_datetime)}</td>
                  <td>
                    <button type="button" className="subtle p-0 text-start fw-semibold" onClick={() => setSelected({ event, sessions: dates[day].find((item) => item.event.id === event.id)?.sessions ?? [session] })}>
                      {event.title}
                    </button>
                    <br /><small>{session.session_title || event.category?.name}</small>
                  </td>
                  <td>{event.organizer?.full_name ?? '—'}</td>
                  <td><StatusBadge status={event.status} /></td>
                </tr>)}</tbody>
            </table></div>
          </section>
        ))}
      {selected && <EventPartialDetail event={selected.event} sessions={selected.sessions} onClose={() => setSelected(null)} />}
    </main>
  )
}
