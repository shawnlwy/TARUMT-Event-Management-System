import { useEffect, useState } from 'react'
import { Alert, Badge, Button } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import client from '../api/client'
import EmptyState from '../components/EmptyState'
import EventCover from '../components/EventCover'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StaffStatusBadge from '../components/StaffStatusBadge'
import { dateParts, formatDateTime } from '../lib/format'

/**
 * A staff member's events to help run: what they applied for, what the
 * organiser decided, and — for approved ones — the way to the check-in desk.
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

  return (
    <>
      <PageHeader title="Staff events" subtitle="Events you've applied to help run. Once the organiser approves, you can check attendees in." />

      {error && <Alert variant="danger">{error}</Alert>}

      {!error && applications.length === 0 && (
        <EmptyState action={<Button as={Link} to="/events" className="btn-brand">Browse events</Button>}>
          You haven't applied to help at any event yet. Open an event and choose Apply to help.
        </EmptyState>
      )}

      <div className="d-flex flex-column gap-3">
        {applications.map((a) => <StaffEventRow key={a.id} application={a} />)}
      </div>
    </>
  )
}

function StaffEventRow({ application: a }) {
  const e = a.event
  const date = dateParts(e.next_session_at)
  // eslint-disable-next-line react-hooks/purity
  const ended = e.ends_at && new Date(e.ends_at).getTime() < Date.now()
  const canWork = a.status === 'approved' && e.status === 'published' && !ended

  return (
    <div className="ticket-row">
      <div className="ticket-date">
        {date ? (<><span className="month">{date.month}</span><span className="day">{date.day}</span></>) : <span className="month">TBA</span>}
      </div>
      <EventCover event={e} variant="thumb" />
      <div className="ticket-body">
        <div className="d-flex flex-wrap gap-2 mb-2">
          <StaffStatusBadge status={a.status} />
          {e.category && <Badge bg="secondary">{e.category.name}</Badge>}
          {e.status === 'cancelled' && <Badge bg="danger">Event cancelled</Badge>}
          {ended && e.status !== 'cancelled' && <Badge bg="dark" className="border border-secondary-subtle">Ended</Badge>}
        </div>
        <h3><Link to={`/events/${e.id}`} className="link-light link-underline-opacity-0 link-underline-opacity-75-hover">{e.title}</Link></h3>
        <p className="small text-secondary mb-0">
          {e.next_session_at ? formatDateTime(e.next_session_at) : 'No date set'}
          {e.session_count > 1 && ` · ${e.session_count} sessions`}
          {e.organizer && ` · Organiser: ${e.organizer.full_name}`}
        </p>
      </div>
      <div className="ticket-stub">
        {canWork ? (
          <>
            <Button as={Link} to={`/events/${e.id}/check-in`} className="btn-brand w-100" size="sm"><i className="bi bi-qr-code-scan me-1" />Check-in</Button>
            <Button as={Link} to={`/events/${e.id}/participants`} variant="outline-light" className="w-100" size="sm">Participants</Button>
          </>
        ) : (
          <Button as={Link} to={`/events/${e.id}`} variant="outline-light" className="w-100" size="sm">View event</Button>
        )}
      </div>
    </div>
  )
}
