/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Event details, register button and "help run this event" application.
 */

import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Col, Form, ProgressBar, Row, Spinner } from 'react-bootstrap'
import { Link, useParams } from 'react-router-dom'
import client from '../api/client'
import Agenda from '../components/Agenda'
import EventCover from '../components/EventCover'
import CampusMapButton from '../components/CampusMapButton'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import { markSeen } from '../lib/statusChanges'
import ConfirmDialog from '../components/ConfirmDialog'
import StaffStatusBadge from '../components/StaffStatusBadge'
import { venueDisplayName } from '../lib/venueDisplayName'
import { canHelpRun, roleOf } from '../lib/roles'
import { dateParts, formatDate, formatDateTime, formatTime } from '../lib/format'

/**
 * Everything an attendee needs to decide whether to register — when,
 * where, who's running it, every session, how many seats are left, when
 * registration closes, and what happens if it's full — before they commit.
 */
export default function EventDetailPage() {
  const { eventId } = useParams()
  const { user } = useAuth()
  const [event, setEvent] = useState(null)
  const [error, setError] = useState(null)

  function load() {
    return client
      .get(`/api/registration/events/${eventId}`, { params: { pictures: 1 } })
      .then((res) => setEvent(res.data))
      .catch((err) =>
        setError(err.response?.status === 404 ? "This event doesn't exist or isn't open to the public." : "This event couldn't be loaded. Refresh to try again."),
      )
  }

  useEffect(() => {
    load()
    // load closes over eventId, already this effect's dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  if (error) {
    return (
      <>
        <PageHeader back={{ to: '/events', label: 'All events' }} title="Event not available" />
        <Alert variant="danger">{error}</Alert>
      </>
    )
  }
  if (!event) return <PageLoading />

  const venueName = venueDisplayName(event.venue?.venue_name ?? event.venue?.name)
  const canOpenMap = (!user || roleOf(user) === 'member') && venueName !== '—'
  const canOpenVenue = roleOf(user) === 'organizer' && event.venue?.status === 'active' && event.venue.venue_id
  const sessions = event.schedules ?? []
  const date = dateParts(event.next_session_at)
  const taken = event.max_capacity - (event.seats_left ?? 0)
  // No seat limit is null (Module 2) or 0 (older events).
  const pct = !event.max_capacity ? 0 : Math.min(100, (taken / event.max_capacity) * 100)
  const openToAll = event.requires_registration === false
  const mine = event.my_registration && event.my_registration.status !== 'cancelled' ? event.my_registration : null
  // Only uploaded image data is rendered, the same rule EventCover applies to the cover.
  const photos = (event.gallery_images ?? []).filter((photo) => /^data:image\/(jpeg|png|webp);base64,/i.test(photo.image_data ?? ''))

  return (
    <>
      {/* The event's title lives in the ticket below — a detail page's hero
          is the event itself, so only the way back sits above it. */}
      <p className="page-back"><Link to="/events">&larr; All events</Link></p>

      {event.status === 'cancelled' && (
        <Alert variant="danger">
          <strong>This event has been cancelled.</strong>
          {event.cancellation_reason && <> Reason: {event.cancellation_reason}</>}
        </Alert>
      )}
      {(event.registration_state === 'ended' || event.status === 'completed') && event.status !== 'cancelled' && (
        <Alert variant="secondary" className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span>This event has ended.</span>
          {user && (
            <Link to={`/events/${event.id}/feedback`} className="btn btn-sm btn-primary">
              {roleOf(user) === 'organizer' || roleOf(user) === 'admin'
                ? 'Review Feedback & Evaluation →'
                : 'Give Feedback & Evaluation →'}
            </Link>
          )}
        </Alert>
      )}

      <EventCover event={event} variant="hero" />
      <div className="ticket-row ticket-row-lg mb-4">
        <div className="ticket-date">
          {date ? (
            <>
              <span className="month">{date.month}</span>
              <span className="day">{date.day}</span>
            </>
          ) : (
            <span className="month">Date TBA</span>
          )}
        </div>

        <div className="ticket-body">
          {event.category && <Badge bg="secondary" className="mb-2">{event.category.name}</Badge>}
          <h1 className="h3 mb-3">{event.title}</h1>
          <dl className="fact-list mb-0">
            <div>
              <dt><i className="bi bi-calendar3" /> When</dt>
              <dd>
                {event.next_session_at ? (
                  <>
                    {formatDate(event.next_session_at)}, {formatTime(event.next_session_at)} – {formatTime(event.ends_at)}
                    {sessions.length > 1 && ` (${sessions.length} sessions)`}
                  </>
                ) : 'To be announced'}
              </dd>
            </div>
            <div>
              <dt><i className="bi bi-geo-alt" /> Where</dt>
              <dd>{canOpenMap ? <CampusMapButton venueName={venueName} /> : canOpenVenue
                ? <Link to={'/organizer/venues/' + event.venue.venue_id}>{venueName}</Link>
                : venueName}</dd>
            </div>
            <div>
              <dt><i className="bi bi-person" /> Organiser</dt>
              <dd>{event.organizer?.full_name ?? '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="ticket-stub">
          {openToAll ? (
            <p className="text-secondary small text-center mb-0">
              <i className="bi bi-door-open d-block fs-4 mb-1" aria-hidden="true" />
              No registration needed.<br />Just turn up on the day.
            </p>
          ) : !event.max_capacity ? (
            <p className="text-secondary small text-center mb-0">{event.registered_count} registered<br />No seat limit</p>
          ) : (
            <div className="w-100">
              <ProgressBar now={pct} variant={event.seats_left === 0 ? 'danger' : undefined} className="mb-1" />
              <p className="text-secondary small text-center mb-0">
                {event.seats_left > 0 ? `${event.seats_left} of ${event.max_capacity} seats left` : `All ${event.max_capacity} seats taken`}
                {event.waitlisted_count > 0 && <><br />{event.waitlisted_count} in the queue</>}
              </p>
            </div>
          )}
          {!openToAll && <RegistrationAction event={event} mine={mine} signedIn={!!user} isAdmin={roleOf(user) === 'admin'} />}
        </div>
      </div>

      <Row className="g-4">
        <Col lg={7}>
          <h2 className="h5 mb-2">About this event</h2>
          <p className="text-secondary prose">{event.description}</p>

          <h2 className="h5 mt-4 mb-1">Schedule</h2>
          <p className="text-secondary small mb-3">
            {sessions.length > 1
              ? `${sessions.length} sessions. You're checked in separately at each one, so your record shows exactly which you attended.`
              : 'All times are Malaysia time.'}
          </p>
          <div className="panel">
            <Agenda sessions={sessions} />
          </div>

          {photos.length > 0 && (
            <>
              <h2 className="h5 mt-4 mb-2">Event photographs</h2>
              <Row xs={2} md={3} className="g-2">
                {photos.map((photo) => (
                  <Col key={photo.id}>
                    <figure className="mb-0">
                      <div className="ratio ratio-4x3">
                        <img src={photo.image_data} alt={photo.caption || 'Event photograph'} loading="lazy" className="rounded object-fit-cover" />
                      </div>
                      {photo.caption && <figcaption className="small text-secondary mt-1">{photo.caption}</figcaption>}
                    </figure>
                  </Col>
                ))}
              </Row>
            </>
          )}
        </Col>

        <Col lg={5}>
          {openToAll ? (
            <div className="panel">
              <h2 className="h6 mb-2">Registration</h2>
              <p className="text-secondary small mb-0">
                This event is open to everyone, so there are no seats to book, no waiting list and no ticket. Just come along.
              </p>
            </div>
          ) : (
          <div className="panel">
            <h2 className="h6 mb-3">Registration</h2>
            <dl className="fact-list compact mb-3">
              <div>
                <dt>Closes</dt>
                <dd>{event.registration_closes_at ? formatDateTime(event.registration_closes_at) : 'No closing date set'}</dd>
              </div>
              <div>
                <dt>Seats</dt>
                <dd>{!event.max_capacity ? 'Unlimited' : `${event.max_capacity} in total`}</dd>
              </div>
              <div>
                <dt>Waiting list</dt>
                <dd>{event.waitlisted_count === 0 ? 'Nobody waiting' : `${event.waitlisted_count} ${event.waitlisted_count === 1 ? 'person' : 'people'} waiting`}</dd>
              </div>
            </dl>

            {event.cancellable_until && (
              <p className="policy-note mb-3">
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                <span>
                  Free cancellation until {formatDateTime(event.cancellable_until)} ({event.cancellation_cutoff_hours} hours
                  before it starts). After that, only the organiser can release your seat.
                </span>
              </p>
            )}

            {event.max_capacity > 0 && (
              <>
                <h3 className="h6 mb-2">If the event is full</h3>
                <ol className="small text-secondary ps-3 mb-0 d-flex flex-column gap-1">
                  <li>You join the waiting list and can see your place in line at any time.</li>
                  <li>When someone cancels, the person at the front of the line gets their seat automatically and is emailed straight away.</li>
                  <li>The line stops moving 24 hours before the event starts. After that, free seats are given out at the check-in desk to whoever from the line arrives first.</li>
                </ol>
              </>
            )}
          </div>
          )}

          {canHelpRun(user) && !event.is_organizer && !openToAll && <StaffHelpPanel event={event} onChanged={load} />}
        </Col>
      </Row>
    </>
  )
}

function RegistrationAction({ event, mine, signedIn, isAdmin }) {
  // The event's own organizer, or an admin: this event is something they
  // manage, not something they register for.
  if (event.is_organizer || isAdmin) {
    return (
      <Button as={Link} to={`/events/${event.id}/participants`} variant="outline-light" className="w-100">
        <i className="bi bi-people me-1" /> {isAdmin ? 'View participants' : 'Manage participants'}
      </Button>
    )
  }

  if (mine) {
    return (
      <div className="d-flex flex-column align-items-center gap-2 w-100">
        <StatusBadge status={mine.status} position={mine.waitlist_position} />
        <Button as={Link} to={`/my/registrations/${mine.id}`} variant="outline-light" className="w-100">
          {mine.status === 'waitlisted' ? 'Track my place in line' : 'View my ticket'}
        </Button>
      </div>
    )
  }

  if (!['open', 'waitlist'].includes(event.registration_state)) {
    return (
      <p className="text-secondary small text-center mb-0">
        {{
          started: 'This event has already started.',
          ended: 'This event has ended.',
          cancelled: 'This event was cancelled.',
        }[event.registration_state] ?? 'Registration is closed.'}
      </p>
    )
  }

  return (
    <Button
      as={Link}
      to={signedIn ? `/events/${event.id}/register` : '/login'}
      state={signedIn ? undefined : { from: `/events/${event.id}/register` }}
      className="btn-brand w-100"
    >
      {!signedIn ? 'Sign in to register' : event.registration_state === 'waitlist' ? (
        <><i className="bi bi-hourglass-split me-1" /> Join waiting list</>
      ) : (
        <><i className="bi bi-ticket-perforated me-1" /> Register</>
      )}
    </Button>
  )
}

/**
 * Event Staff: a staff member offers to help run this event. The organiser
 * approves or declines; once approved they can check attendees in here.
 */
function StaffHelpPanel({ event, onChanged }) {
  const { user } = useAuth()
  const application = event.my_staff_application
  const status = application?.status
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const running = event.status === 'published' && !['ended', 'cancelled'].includes(event.registration_state)

  async function apply(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await client.post(`/api/events/${event.id}/staff-applications`, { message: message.trim() || null })
      setMessage('')
      await onChanged()
    } catch (err) {
      setError(err.response?.data?.errors?.message?.[0] ?? err.response?.data?.message ?? "Your application couldn't be sent. Try again.")
    } finally {
      setBusy(false)
    }
  }

  async function withdraw() {
    setBusy(true)
    setError(null)
    try {
      await client.delete(`/api/events/${event.id}/staff-applications`)
      markSeen(user.id, 'staff', event.id, 'withdrawn')
      setConfirmWithdraw(false)
      await onChanged()
    } catch (err) {
      setError(err.response?.data?.message ?? "Your application couldn't be withdrawn. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel mt-4">
      <h2 className="h6 mb-2">Help run this event</h2>

      <ConfirmDialog
        show={confirmWithdraw}
        title={status === 'approved' ? 'Leave the staff?' : 'Withdraw your application?'}
        confirmLabel={status === 'approved' ? 'Leave the staff' : 'Withdraw application'}
        busy={busy}
        error={error}
        onConfirm={withdraw}
        onCancel={() => setConfirmWithdraw(false)}
      >
        {status === 'approved'
          ? "You won't be able to check attendees in any more. You can apply again later, and the organiser will need to approve you again."
          : 'The organiser will no longer see your application. You can apply again later.'}
      </ConfirmDialog>

      {(!status || status === 'withdrawn') && (running ? (
        <Form onSubmit={apply}>
          <p className="small text-secondary">
            Offer to help at the door. If the organiser approves you, you become event staff and can check attendees in at this event.
          </p>
          <Form.Group controlId="staffMessage" className="mb-2">
            <Form.Label className="small">Note to the organiser <span className="text-secondary">(optional)</span></Form.Label>
            <Form.Control as="textarea" rows={2} maxLength={300} value={message} placeholder="e.g. I can help from 9 am to noon" onChange={(e) => setMessage(e.target.value)} />
          </Form.Group>
          <Button type="submit" className="btn-brand" disabled={busy}>
            {busy ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-person-badge me-1" /> Apply to help</>}
          </Button>
        </Form>
      ) : (
        <p className="small text-secondary mb-0">This event isn't taking staff.</p>
      ))}

      {status && status !== 'withdrawn' && (
        <>
          <StaffStatusBadge status={status} />
          <p className="small text-secondary mt-2 mb-2">
            {{
              pending: "The organiser hasn't decided yet. You'll be emailed when they do.",
              approved: 'You can check attendees in at this event.',
              rejected: "The organiser didn't accept your application for this event.",
              revoked: "The organiser removed you from this event's staff.",
            }[status]}
          </p>
          {status === 'approved' && running && (
            <div className="d-flex flex-wrap gap-2 mb-2">
              <Button as={Link} to={`/events/${event.id}/check-in`} className="btn-brand" size="sm"><i className="bi bi-qr-code-scan me-1" /> Check-in</Button>
              <Button as={Link} to={`/events/${event.id}/participants`} variant="outline-light" size="sm">Participants</Button>
            </div>
          )}
          {['pending', 'approved'].includes(status) && (
            <Button variant="link" size="sm" className="p-0" onClick={() => { setError(null); setConfirmWithdraw(true) }}>
              {status === 'approved' ? 'Leave the staff' : 'Withdraw application'}
            </Button>
          )}
        </>
      )}

      {error && !confirmWithdraw && <Alert variant="danger" className="small mt-3 mb-0">{error}</Alert>}
    </div>
  )
}
