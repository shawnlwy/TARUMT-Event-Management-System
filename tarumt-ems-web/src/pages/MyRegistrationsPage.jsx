/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 * Purpose:  The user's registrations with the next-event card.
 */

import { useEffect, useState } from 'react'
import { Alert, Button, Form } from 'react-bootstrap'
import { Link, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import AppliedFilters from '../components/AppliedFilters'
import EmptyState from '../components/EmptyState'
import EventCover from '../components/EventCover'
import NextUpCard from '../components/NextUpCard'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StatusBadge from '../components/StatusBadge'
import { dateParts, formatDateTime } from '../lib/format'
import { currentOrNextSession } from '../lib/sessions'

const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'registered', label: 'Confirmed' },
  { key: 'waitlisted', label: 'In the queue' },
  { key: 'cancelled', label: 'Cancelled' },
]

/** Sort order: whatever needs action first, then by date. */
const PRIORITY = { registered: 1, waitlisted: 2, cancelled: 3 }

function startOf(r) {
  const s = r.event.schedules?.[0]?.start_datetime
  return s ? new Date(s).getTime() : null
}
function endOf(r) {
  const ends = (r.event.schedules ?? []).map((s) => new Date(s.end_datetime).getTime())
  return ends.length ? Math.max(...ends) : null
}

export default function MyRegistrationsPage() {
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const status = params.get('status') ?? ''
  const time = params.get('time') ?? 'upcoming'

  function setParam(key, value, fallback = '') {
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (value && value !== fallback) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true })
  }

  useEffect(() => {
    client
      .get('/api/my/registrations')
      .then((res) => setRegistrations(res.data))
      .catch(() => setError("Your registrations couldn't be loaded. Refresh to try again."))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <PageLoading />

  // eslint-disable-next-line react-hooks/purity
  const now = Date.now()
  // An event the organiser cancelled is over too: it isn't "coming up".
  const isPast = (r) => r.event.status === 'cancelled' || (endOf(r) ?? Infinity) < now
  const inTime = registrations.filter((r) => (time === 'all' ? true : time === 'past' ? isPast(r) : !isPast(r)))
  const needle = query.trim().toLowerCase()
  const visible = inTime
    .filter((r) => !status || r.status === status)
    .filter((r) => !needle || r.event.title.toLowerCase().includes(needle) || r.event.category?.name.toLowerCase().includes(needle))
    .sort((a, b) => PRIORITY[a.status] - PRIORITY[b.status] || (startOf(a) ?? Infinity) - (startOf(b) ?? Infinity))

  // The next event I hold a seat for — pinned on top with the ticket one tap away.
  const next = registrations
    .filter((r) => r.status === 'registered' && !isPast(r))
    .map((r) => ({ r, session: currentOrNextSession(r.event.schedules) }))
    .sort((a, b) => new Date(a.session?.start_datetime ?? 8.64e15) - new Date(b.session?.start_datetime ?? 8.64e15))[0]
  const queued = registrations.filter((r) => r.status === 'waitlisted' && !isPast(r)).length

  const chips = [
    needle && { key: 'q', label: `“${query.trim()}”`, onRemove: () => setParam('q', '') },
    status && { key: 'status', label: STATUS_TABS.find((t) => t.key === status).label, onRemove: () => setParam('status', '') },
  ].filter(Boolean)

  return (
    <>
      <PageHeader title="My registrations" subtitle="Your tickets and your place in any waiting lists." />

      {error && <Alert variant="danger">{error}</Alert>}


      {registrations.length === 0 && !error ? (
        <EmptyState action={<Button as={Link} to="/events" className="btn-brand">Browse events</Button>}>
          You haven't registered for any events yet.
        </EmptyState>
      ) : (
        <>
          {next && (
            <NextUpCard
              label="Your next event"
              event={next.r.event}
              session={next.session}
              actions={(
                <>
                  <Button as={Link} to={`/my/registrations/${next.r.id}`} className="btn-brand">
                    <i className="bi bi-qr-code me-1" aria-hidden="true" />Show my ticket
                  </Button>
                  <Button as={Link} to={`/events/${next.r.event.id}`} variant="outline-light">Event details</Button>
                </>
              )}
            >
              {queued > 0 && (
                <p className="small text-secondary mb-0 mt-1">
                  You're also in the queue for {queued} other event{queued === 1 ? '' : 's'}.
                </p>
              )}
            </NextUpCard>
          )}

          <div className="filter-bar" role="search">
            <Form.Group controlId="regSearch" className="filter-search">
              <Form.Label>Search</Form.Label>
              <Form.Control type="search" placeholder="Event name or category" value={query} onChange={(e) => setParam('q', e.target.value)} />
            </Form.Group>
            <Form.Group controlId="regTime" className="filter-select">
              <Form.Label>Showing</Form.Label>
              <Form.Select value={time} onChange={(e) => setParam('time', e.target.value, 'upcoming')}>
                <option value="upcoming">Upcoming ({registrations.filter((r) => !isPast(r)).length})</option>
                <option value="past">Past ({registrations.filter(isPast).length})</option>
                <option value="all">All ({registrations.length})</option>
              </Form.Select>
            </Form.Group>
          </div>

          <div className="segmented mb-3" role="group" aria-label="Filter by status">
            {STATUS_TABS.map((t) => (
              <button key={t.key || 'all'} type="button" aria-pressed={status === t.key} onClick={() => setParam('status', t.key)}>
                {t.label}
                <span className="count">{t.key ? inTime.filter((r) => r.status === t.key).length : inTime.length}</span>
              </button>
            ))}
          </div>

          <AppliedFilters chips={chips} onClearAll={() => setParams(time !== 'upcoming' ? { time } : {}, { replace: true })} count={visible.length} total={inTime.length} noun="registration" />

          {visible.length === 0 ? (
            <EmptyState
              compact
              action={time !== 'all' && <Button size="sm" variant="outline-light" onClick={() => setParam('time', 'all', 'upcoming')}>Include past events</Button>}
            >
              Nothing here{time === 'upcoming' ? ' coming up' : ''} with these filters.
            </EmptyState>
          ) : (
            <div className="d-flex flex-column gap-2">
              {visible.map((r) => <RegistrationRow key={r.id} registration={r} past={isPast(r)} />)}
            </div>
          )}
        </>
      )}
    </>
  )
}

function RegistrationRow({ registration: r, past }) {
  const first = r.event.schedules?.[0]
  const date = dateParts(first?.start_datetime)
  const attendedCount = new Set((r.attendance_logs ?? []).map((l) => l.schedule_id)).size
  const sessionCount = r.event.schedules?.length ?? 0

  return (
    <Link to={`/my/registrations/${r.id}`} className={`ticket-row ticket-row-sm text-reset text-decoration-none ${r.status === 'cancelled' || past ? 'is-muted' : ''}`}>
      <div className="ticket-date">
        {date ? (<><span className="month">{date.month}</span><span className="day">{date.day}</span></>) : <span className="month">TBA</span>}
      </div>
      <EventCover event={r.event} variant="thumb" />
      <div className="ticket-body">
        <h3 className="event-title mb-1">{r.event.title}</h3>
        <p className="small text-secondary mb-0">
          {first ? formatDateTime(first.start_datetime) : 'Date to be announced'}
          {r.status === 'registered' && sessionCount > 0 && (past || attendedCount > 0) && ` · attended ${attendedCount} of ${sessionCount}`}
          {r.status === 'waitlisted' && !past && ` · ${r.waitlist_position - 1} ahead of you`}
        </p>
      </div>
      <div className="ticket-stub">
        {r.event.status === 'cancelled' && r.status !== 'cancelled'
          ? <span className="badge rounded-pill text-bg-danger">Event cancelled</span>
          : past && r.status === 'waitlisted'
            ? <span className="badge rounded-pill text-bg-secondary">No seat</span>
            : <StatusBadge status={r.status} position={r.waitlist_position} />}
      </div>
    </Link>
  )
}
