/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import { EventDetailContent } from '../components/EventDetailModal'
import FeedbackDialog from '../components/FeedbackDialog'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { venueDetailHref } from '../lib/venueLinks'
import '../styles/event-planning.css'
import '../styles/venue.css'
import '../styles/organizer-events.css'

const ACTIVE_BOOKING_STATUSES = ['pending', 'approved']
const DECISION_LABEL = {
  approved: 'Approved',
  revision_requested: 'Revision requested',
  rejected: 'Rejected',
}

function timeOf(value) {
  return value ? new Date(value).getTime() : NaN
}

// Earliest session start and latest session end across all sessions.
function eventSpan(schedules) {
  const starts = schedules.map((s) => timeOf(s.start_datetime)).filter((t) => !Number.isNaN(t))
  const ends = schedules.map((s) => timeOf(s.end_datetime)).filter((t) => !Number.isNaN(t))
  return {
    first: starts.length ? new Date(Math.min(...starts)).toISOString() : null,
    last: ends.length ? new Date(Math.max(...ends)).toISOString() : null,
  }
}

function SummaryCard({ label, children }) {
  return (
    <div className="organizer-summary-card">
      <span className="organizer-summary-label">{label}</span>
      <div className="organizer-summary-value">{children}</div>
    </div>
  )
}

export default function OrganizerEventDetailsPage() {
  const { eventId } = useParams()
  const { search } = useLocation()
  const [event, setEvent] = useState(null)
  const [error, setError] = useState('')
  const [showError, setShowError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/events/' + eventId, { signal: controller.signal })
      .then(({ data }) => setEvent(data.event))
      .catch((failure) => {
        if (controller.signal.aborted) return
        const status = failure.response?.status
        setError(status === 403 || status === 404 ? 'This event is unavailable or you do not have permission to view it.'
          : getErrorMessage(failure, 'Could not load the event.'))
        setShowError(true)
      })
    return () => controller.abort()
  }, [eventId])

  const schedules = event?.schedules ?? []
  const bookings = event?.venue_bookings ?? []
  const activeBooking = bookings.find((b) => ACTIVE_BOOKING_STATUSES.includes(b.status))
  const approvals = [...(event?.approvals ?? [])].sort((a, b) => timeOf(b.decided_at) - timeOf(a.decided_at))
  const staff = event?.staff ?? []
  const staffApproved = staff.filter((s) => s.status === 'approved').length
  const staffPending = staff.filter((s) => s.status === 'pending').length
  const { first, last } = eventSpan(schedules)
  const setup = schedules[0]?.setup_start_datetime
  const teardown = schedules[0]?.teardown_end_datetime
  const participantsPath = '/events/' + eventId + '/participants'
  const latestApproval = approvals[0]

  return <main className="event-planning organizer-planning venue-module">
    <PageHeader title={event ? event.title || 'Untitled Draft' : 'Event Details'}
      actions={<Link className="venue-overview-link" to={'/organizer/events' + search}>Back to My Events</Link>}>
      {event && <div className="event-detail-pills">
        <StatusBadge status={event.status} />
        {[event.category?.name, event.series?.name, event.edition_label].filter(Boolean).join(' · ')}
      </div>}
    </PageHeader>

    {event ? <>
      <div className="organizer-quick-links">
        <Link className="btn btn-secondary btn-sm" to={participantsPath}>Participants</Link>
        <Link className="btn btn-secondary btn-sm" to={participantsPath + '?tab=staff'}>Staff ({staffApproved} approved{staffPending ? `, ${staffPending} pending` : ''})</Link>
        <Link className="btn btn-secondary btn-sm" to="/organizer/events">Manage in My Events</Link>
      </div>

      <div className="organizer-summary-grid">
        <SummaryCard label="Event time">
          {first ? <>{formatDateTime(first)} <span className="muted">→</span> {formatDateTime(last)}</> : 'No sessions yet'}
        </SummaryCard>
        <SummaryCard label="Setup & teardown">
          {setup && teardown ? <>{formatDateTime(setup)} <span className="muted">→</span> {formatDateTime(teardown)}</> : 'Not set'}
        </SummaryCard>
        <SummaryCard label="Venue">
          {event.requires_venue === false ? 'Not required (online)'
            : activeBooking ? <>
              {activeBooking.venue?.venue_name || `Venue #${activeBooking.venue_id}`} <StatusBadge status={activeBooking.status} />
            </>
            : 'Not booked yet'}
        </SummaryCard>
        <SummaryCard label="Registration">
          {event.requires_registration
            ? `Required · max ${event.max_capacity ?? 'unlimited'}${event.registration_deadline ? ` · closes ${formatDateTime(event.registration_deadline)}` : ''}`
            : 'Walk-in (no registration)'}
        </SummaryCard>
        <SummaryCard label="Latest review">
          {latestApproval
            ? <>{DECISION_LABEL[latestApproval.decision] ?? latestApproval.decision} · {formatDateTime(latestApproval.decided_at)}</>
            : 'Not reviewed yet'}
        </SummaryCard>
      </div>

      {event.requires_venue !== false && <section className="session-box organizer-section">
        <h4 className="organizer-section-title">Venue bookings</h4>
        {bookings.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No venue booked yet. Request one from My Events.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>Venue</th><th>Window</th><th>Status</th><th>Remarks</th><th>Action</th>
              </tr></thead>
              <tbody>{bookings.map((b) => (
                <tr key={b.id}>
                  <td>
                    <strong>{b.venue?.venue_name || `Venue #${b.venue_id}`}</strong>
                    <div className="muted">Capacity {b.venue?.max_capacity ?? '—'}{b.venue?.floor ? ` · Floor ${b.venue.floor}` : ''}</div>
                  </td>
                  <td className="muted">{formatDateTime(b.start_datetime)} → {formatDateTime(b.end_datetime)}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td>{b.remarks || '—'}</td>
                  <td>
                    <Link className="btn btn-secondary btn-sm" to={venueDetailHref(b.venue_id, b.start_datetime, b.end_datetime)} target="_blank" rel="noreferrer">
                      View venue
                    </Link>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>}

      <EventDetailContent event={event} className="organizer-detail-content" organizerView />

      <section className="session-box organizer-section">
        <h4 className="organizer-section-title">Review history</h4>
        {approvals.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No admin decisions yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Decision</th><th>By</th><th>Date</th><th>Remarks</th></tr></thead>
              <tbody>{approvals.map((a) => (
                <tr key={a.id}>
                  <td>{DECISION_LABEL[a.decision] ?? a.decision}</td>
                  <td>{a.admin?.full_name ?? '—'}</td>
                  <td className="muted">{formatDateTime(a.decided_at)}</td>
                  <td style={{ whiteSpace: 'pre-wrap' }}>{a.remarks || '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </> : <p className="list-message" role={error ? 'alert' : 'status'}>{error || 'Loading event details…'}</p>}

    {showError && <FeedbackDialog variant="error" messages={[error]} onClose={() => setShowError(false)} />}
  </main>
}
