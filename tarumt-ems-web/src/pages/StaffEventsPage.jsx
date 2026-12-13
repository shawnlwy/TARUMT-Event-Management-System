/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Events the member has been approved to help run.
 */

import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Col, Row } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import client from '../api/client'
import EmptyState from '../components/EmptyState'
import EventCover from '../components/EventCover'
import NextUpCard from '../components/NextUpCard'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StaffStatusBadge from '../components/StaffStatusBadge'
import { dateParts, formatDateTime } from '../lib/format'
import { currentOrNextSession } from '../lib/sessions'

/**
 * A staff member's events to help run: what they applied for, what the
 * organiser decided, and — for approved ones — the way to the check-in desk.
 * The next shift is pinned on top; the rest is grouped by what can be done.
 */
export default function StaffEventsPage() {
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    client
      .get('/api/my/staff-events')
      .then((res) => setApplications(res.data))
      .catch(() => setError("Your staff events couldn't be loaded. Refresh to try again."))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <PageLoading />

  const active = applications.filter(canWork)
  const waiting = applications.filter((a) => a.status === 'pending' && !isOver(a.event))
  const other = applications.filter((a) => !active.includes(a) && !waiting.includes(a))
  const next = [...active]
    .map((a) => ({ a, session: currentOrNextSession(a.event.schedules) }))
    .sort((x, y) => new Date(x.session?.start_datetime ?? 8.64e15) - new Date(y.session?.start_datetime ?? 8.64e15))[0]

  return (
    <>
      <PageHeader title="Staff Events" subtitle="Events you've applied to help run. Once the organiser approves, you can check attendees in." />

      {error && <Alert variant="danger">{error}</Alert>}

      {!error && applications.length === 0 && (
        <EmptyState action={<Button as={Link} to="/events" className="btn-brand">Browse events</Button>}>
          You haven't applied to help at any event yet. Open an event and choose Apply to help.
        </EmptyState>
      )}

      {next && (
        <NextUpCard
          label="Your next shift"
          event={next.a.event}
          session={next.session}
          actions={(
            <>
              <Button as={Link} to={`/events/${next.a.event.id}/check-in`} className="btn-brand"><i className="bi bi-qr-code-scan me-1" aria-hidden="true" />Check people in</Button>
              <Button as={Link} to={`/events/${next.a.event.id}/participants`} variant="outline-light">Participants</Button>
            </>
          )}
        >
          {next.a.event.organizer && <p className="small text-secondary mb-0 mt-1">Organiser: {next.a.event.organizer.full_name}</p>}
        </NextUpCard>
      )}

      {applications.length > 0 && (
        <Row className="g-4">
          <Col lg={8}>
            {/* The pinned shift isn't listed a second time underneath. */}
            <StaffGroup title={next ? 'Also on the staff' : 'On the staff'} rows={active.filter((a) => a !== next?.a)} />
            <StaffGroup title="Waiting for the organiser" rows={waiting} />
            <StaffGroup title="Ended, cancelled or declined" rows={other} />
          </Col>
          <Col lg={4}>
            <aside className="panel">
              <h2 className="h6">What event staff can do</h2>
              <ul className="small text-secondary ps-3 mb-0 d-grid gap-1">
                <li>Scan attendees' QR tickets at the door once check-in opens for a session.</li>
                <li>Check someone in by hand from the participant list if their phone won't scan.</li>
                <li>See who has registered and who is still on the waiting list.</li>
                <li>You can't check yourself in — ask the organiser or another staff member.</li>
              </ul>
            </aside>
          </Col>
        </Row>
      )}
    </>
  )
}

function isOver(e) {
  return ['cancelled', 'completed', 'suspended'].includes(e.status) || Boolean(e.ends_at && new Date(e.ends_at).getTime() < Date.now())
}

function canWork(a) {
  return a.status === 'approved' && a.event.status === 'published' && !isOver(a.event)
}

function StaffGroup({ title, rows }) {
  if (rows.length === 0) return null
  return (
    <section className="mb-4">
      <h2 className="h6 text-secondary mb-2">{title} <span className="fw-normal">({rows.length})</span></h2>
      <div className="d-flex flex-column gap-3">
        {rows.map((a) => <StaffEventRow key={a.id} application={a} />)}
      </div>
    </section>
  )
}

function StaffEventRow({ application: a }) {
  const e = a.event
  const date = dateParts(e.next_session_at)
  const ended = isOver(e) && !['cancelled', 'suspended'].includes(e.status)

  return (
    <div className="ticket-row ticket-row-sm">
      <div className="ticket-date">
        {date ? (<><span className="month">{date.month}</span><span className="day">{date.day}</span></>) : <span className="month">TBA</span>}
      </div>
      <EventCover event={e} variant="thumb" />
      <div className="ticket-body">
        <div className="d-flex flex-wrap gap-2 mb-2">
          <StaffStatusBadge status={a.status} />
          {e.category && <Badge bg="secondary">{e.category.name}</Badge>}
          {e.status === 'cancelled' && <Badge bg="danger">Event cancelled</Badge>}
          {e.status === 'suspended' && <Badge bg="warning" text="dark">Event Suspended</Badge>}
          {ended && <Badge bg="dark" className="border border-secondary-subtle">Ended</Badge>}
        </div>
        <h3><Link to={`/events/${e.id}`} className="event-title-link">{e.title}</Link></h3>
        <p className="small text-secondary mb-0">
          {e.next_session_at ? formatDateTime(e.next_session_at) : 'No date set'}
          {e.session_count > 1 && ` · ${e.session_count} sessions`}
          {e.organizer && ` · Organiser: ${e.organizer.full_name}`}
        </p>
      </div>
      <div className="ticket-stub">
        {canWork(a) ? (
          <>
            <Button as={Link} to={`/events/${e.id}/check-in`} className="btn-brand w-100" size="sm"><i className="bi bi-qr-code-scan me-1" />Check-in</Button>
            <Button as={Link} to={`/events/${e.id}/participants`} variant="outline-light" className="w-100" size="sm">Participants</Button>
          </>
        ) : (
          <Button as={Link} to={`/events/${e.id}`} variant="outline-light" className="w-100" size="sm">View Event</Button>
        )}
      </div>
    </div>
  )
}
