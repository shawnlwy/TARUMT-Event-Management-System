/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Organizer's events with seat, queue and check-in counts.
 */

import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Form, ProgressBar } from 'react-bootstrap'
import { Link, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import AppliedFilters from '../components/AppliedFilters'
import EmptyState from '../components/EmptyState'
import EventCover from '../components/EventCover'
import PageHeader from '../components/PageHeader'
import EventPlanningWorkspace from '../components/EventPlanningWorkspace'
import EventPlanningPage from './EventPlanningPage'
import PageLoading from '../components/PageLoading'
import { useAuth } from '../context/useAuth'
import { dateParts, formatDateTime } from '../lib/format'
import { roleOf } from '../lib/roles'

const PHASES = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'live', label: 'Happening now' },
  { key: 'past', label: 'Past' },
  { key: '', label: 'All' },
]

function phaseOf(e, now) {
  // A cancelled event is over, whatever its dates say.
  if (e.status === 'cancelled') return 'past'
  const start = e.next_session_at ? new Date(e.next_session_at).getTime() : null
  const end = e.ends_at ? new Date(e.ends_at).getTime() : null
  if (start && end && now >= start && now <= end) return 'live'
  if (end && now > end) return 'past'
  return 'upcoming'
}

/**
 * The organiser's home: every event they run, with the numbers they check
 * most (seats filled, queue, check-ins) and one click to each tool.
 */
export default function OrganizerEventsPage() {
  const { user } = useAuth()
  return roleOf(user) === 'admin' ? <AttendanceEventsPage /> : <EventPlanningWorkspace Page={EventPlanningPage} />
}

function AttendanceEventsPage() {
  const { user } = useAuth()
  const isAdmin = roleOf(user) === 'admin'
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const phase = params.get('phase') ?? 'upcoming'
  const status = params.get('status') ?? ''

  function setParam(key, value, fallback = '') {
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (value !== fallback && value !== '') next.set(key, value)
      else if (value === '' && fallback !== '') next.set(key, '')
      else next.delete(key)
      return next
    }, { replace: true })
  }

  useEffect(() => {
    client
      .get('/api/organizer/events')
      .then((res) => setEvents(res.data))
      .catch((err) => setError(err.response?.status === 403 ? 'Only organisers can manage events.' : "Your events couldn't be loaded. Refresh to try again."))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <PageLoading />

  // eslint-disable-next-line react-hooks/purity
  const now = Date.now()
  const needle = query.trim().toLowerCase()
  const visible = events
    .filter((e) => !phase || phaseOf(e, now) === phase)
    .filter((e) => !status || e.status === status)
    .filter((e) => !needle || e.title.toLowerCase().includes(needle))
  const statuses = [...new Set(events.map((e) => e.status))]
  const chips = [
    needle && { key: 'q', label: `“${query.trim()}”`, onRemove: () => setParam('q', '') },
    status && { key: 'status', label: `Status: ${status}`, onRemove: () => setParam('status', '') },
  ].filter(Boolean)

  return (
    <>
      {isAdmin
        ? <PageHeader title="All events" subtitle="Seats, waiting lists and check-ins for every event, read-only." />
        : <PageHeader title="My Events" subtitle="Seats, waiting lists and check-ins for the events you organise." />}

      {error && <Alert variant="danger">{error}</Alert>}

      {!error && events.length === 0 && (
        <EmptyState>{isAdmin ? 'No events have been created yet.' : "You aren't organising any events yet."} Events are created and approved in Event Planning (Module 2).</EmptyState>
      )}

      {events.length > 0 && (
        <>
          <div className="filter-bar" role="search">
            <Form.Group controlId="orgSearch" className="filter-search">
              <Form.Label>Search</Form.Label>
              <Form.Control type="search" placeholder="Event name" value={query} onChange={(e) => setParam('q', e.target.value)} />
            </Form.Group>
            {statuses.length > 1 && (
              <Form.Group controlId="orgStatus" className="filter-select">
                <Form.Label>Publication status</Form.Label>
                <Form.Select value={status} onChange={(e) => setParam('status', e.target.value)}>
                  <option value="">Any</option>
                  {statuses.map((s) => <option key={s} value={s}>{s} ({events.filter((e) => e.status === s).length})</option>)}
                </Form.Select>
              </Form.Group>
            )}
          </div>
          <div className="segmented mb-3" role="group" aria-label="Filter by date">
            {PHASES.map((p) => (
              <button key={p.key || 'all'} type="button" aria-pressed={phase === p.key} onClick={() => setParam('phase', p.key, 'upcoming')}>
                {p.label}<span className="count">{p.key ? events.filter((e) => phaseOf(e, now) === p.key).length : events.length}</span>
              </button>
            ))}
          </div>
          <AppliedFilters chips={chips} onClearAll={() => setParams(phase !== 'upcoming' ? { phase } : {}, { replace: true })} count={visible.length} total={events.length} noun="event" />

          {visible.length === 0 && <EmptyState compact>No events match these filters.</EmptyState>}

          <div className="d-flex flex-column gap-3">
            {visible.map((e) => <OrganizerEventRow key={e.id} event={e} phase={phaseOf(e, now)} readOnly={isAdmin} />)}
          </div>
        </>
      )}
    </>
  )
}

function OrganizerEventRow({ event: e, phase, readOnly }) {
  // Module 2's "open to all" events take no registrations: nothing to manage here.
  const openToAll = e.requires_registration === false
  const date = dateParts(e.next_session_at)
  const held = e.registered_count
  const pct = e.max_capacity ? Math.min(100, (held / e.max_capacity) * 100) : 0
  const checkinPct = e.registered_count ? Math.round((e.checked_in_count / e.registered_count) * 100) : 0

  return (
    <div className="ticket-row">
      <div className="ticket-date">
        {date ? (<><span className="month">{date.month}</span><span className="day">{date.day}</span></>) : <span className="month">TBA</span>}
      </div>
      <EventCover event={e} variant="thumb" />
      <div className="ticket-body">
        <div className="d-flex flex-wrap gap-2 mb-2">
          {e.category && <Badge bg="secondary">{e.category.name}</Badge>}
          {e.status !== 'published' && <Badge bg="dark" className="border border-secondary-subtle">{e.status}</Badge>}
          {phase === 'live' && <span className="agenda-live"><span className="live-dot" /> Happening now</span>}
          {!readOnly && phase !== 'past' && e.pending_staff_count > 0 && (
            <Link to={`/events/${e.id}/participants?tab=staff`} className="badge text-bg-warning text-decoration-none">
              <i className="bi bi-person-badge me-1" />
              {e.pending_staff_count === 1 ? '1 staff application to review' : `${e.pending_staff_count} staff applications to review`}
            </Link>
          )}
        </div>
        <h3><Link to={`/events/${e.id}`} className="link-light link-underline-opacity-0 link-underline-opacity-75-hover">{e.title}</Link></h3>
        <p className="small text-secondary mb-2">
          {e.next_session_at ? formatDateTime(e.next_session_at) : 'No date set'}
          {e.session_count > 1 && ` · ${e.session_count} sessions`}
        </p>
        {openToAll ? (
          <p className="small text-secondary mb-0"><i className="bi bi-door-open me-1" aria-hidden="true" />Open to all, no registration, so there's no list or check-in for this event.</p>
        ) : (<>
        {e.max_capacity > 0 && <ProgressBar now={pct} variant={pct >= 100 ? 'danger' : undefined} className="mb-2" style={{ maxWidth: 320 }} />}
        <div className="stat-inline">
          <span><strong>{e.registered_count}</strong>{e.max_capacity ? `of ${e.max_capacity} seats` : 'registered'}</span>
          <span><strong>{e.waitlisted_count}</strong>waiting</span>
          <span><strong>{e.checked_in_count}</strong>checked in{e.registered_count > 0 && ` (${checkinPct}%)`}</span>
          <span><strong>{e.cancelled_count}</strong>cancelled</span>
        </div>
        </>)}
      </div>
      <div className="ticket-stub">
        {openToAll ? (
          <Button as={Link} to={`/events/${e.id}`} variant="outline-light" className="w-100" size="sm">View event</Button>
        ) : (<>
        <Button as={Link} to={`/events/${e.id}/participants`} className="btn-brand w-100" size="sm">{readOnly ? 'View participants' : 'Participants'}</Button>
        {/* Only a published event takes check-ins (not a draft or a cancelled one). */}
        {!readOnly && e.status === 'published' && <Button as={Link} to={`/events/${e.id}/check-in`} variant="outline-light" className="w-100" size="sm"><i className="bi bi-qr-code-scan me-1" />Check-in</Button>}
        <Button as={Link} to={`/events/${e.id}/report`} variant="outline-light" className="w-100" size="sm"><i className="bi bi-bar-chart me-1" />Report</Button>
        </>)}
      </div>
    </div>
  )
}
