/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 * Purpose:  Registration preview and confirmation (clash warning, seat or queue).
 */

import { useEffect, useState } from 'react'
import { Alert, Button, Col, Form, Row, Spinner } from 'react-bootstrap'
import { Link, useNavigate, useParams } from 'react-router-dom'
import client from '../api/client'
import EventCover from '../components/EventCover'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import { venueDisplayName } from '../lib/venueDisplayName'
import { dateParts, formatDate, formatDateTime, formatTime } from '../lib/format'

/**
 * Confirm a registration: who it's for (the signed-in account), what will
 * happen (a seat, or a place in the queue), anything that clashes with the
 * attendee's timetable, and the cancellation rule — all before committing.
 */
export default function RegisterEventPage() {
  const { eventId } = useParams()
  const navigate = useNavigate()

  const [event, setEvent] = useState(null)
  const [preview, setPreview] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const [clashError, setClashError] = useState(null)
  const [submitError, setSubmitError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    Promise.all([client.get(`/api/registration/events/${eventId}`), client.get(`/api/events/${eventId}/registration-preview`)])
      .then(([eventRes, previewRes]) => {
        setEvent(eventRes.data)
        setPreview(previewRes.data)
      })
      .catch((err) =>
        setLoadError(err.response?.status === 404 ? "This event doesn't exist or isn't open for registration." : "The registration page couldn't be loaded. Refresh to try again."),
      )
  }, [eventId])

  const back = { to: `/events/${eventId}`, label: 'Back to event' }

  if (loadError) {
    return (
      <>
        <PageHeader back={back} title="Register" />
        <Alert variant="danger">{loadError}</Alert>
      </>
    )
  }
  if (!event || !preview) return <PageLoading />

  if (!preview.eligible) {
    return (
      <>
        <PageHeader back={back} title="You can't register for this event" subtitle={event.title} />
        <Alert variant="warning">
          <ul className="mb-0 ps-3">
            {preview.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </Alert>
        <Button as={Link} to="/my/registrations" variant="outline-light">Go to my registrations</Button>
      </>
    )
  }

  const needsClashAck = preview.clashes.length > 0
  const willWait = preview.outcome === 'waitlisted'

  async function submit(e) {
    e.preventDefault()
    if (needsClashAck && !acknowledged) {
      setClashError('Confirm you still want to register despite the clash.')
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await client.post(`/api/events/${eventId}/register`, { acknowledge_clash: acknowledged })
      navigate(`/my/registrations/${res.data.id}`, { replace: true, state: { justRegistered: true, expectedOutcome: preview.outcome } })
    } catch (err) {
      const fieldError = err.response?.data?.errors?.acknowledge_clash?.[0]
      if (fieldError) setClashError(fieldError)
      else setSubmitError(err.response?.data?.message ?? "Your registration couldn't be sent. Check your connection and try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeader back={back} title={willWait ? 'Join the waiting list' : 'Register'} subtitle={event.title} />

      <Row className="g-4">
        <Col lg={7}>
          <Form noValidate onSubmit={submit} className="panel">
            <h2 className="h5 mb-1">Registering as</h2>
            <p className="text-secondary small mb-3">
              Your registration is made under your TAR UMT account — this is what the organiser sees at check-in.
            </p>
            <dl className="fact-list compact mb-4">
              <div><dt>Name</dt><dd>{preview.attendee.full_name}</dd></div>
              <div><dt>Student / staff ID</dt><dd className="registration-code">{preview.attendee.university_id}</dd></div>
              <div><dt>Email</dt><dd>{preview.attendee.email}</dd></div>
              {preview.attendee.faculty && <div><dt>Faculty</dt><dd>{preview.attendee.faculty}</dd></div>}
            </dl>

            {needsClashAck && (
              <Alert variant="warning">
                <p className="fw-semibold mb-1"><i className="bi bi-exclamation-triangle me-1" /> This clashes with your timetable</p>
                <ul className="small mb-2 ps-3">
                  {preview.clashes.map((c, i) => (
                    <li key={i}>
                      {c.session_title} overlaps <strong>{c.other_event_title}</strong> ({c.other_session_title}, {formatDateTime(c.other_start)} – {formatTime(c.other_end)})
                    </li>
                  ))}
                </ul>
                <Form.Check
                  id="acknowledge_clash"
                  label="I understand and still want to register"
                  checked={acknowledged}
                  onChange={(e) => { setAcknowledged(e.target.checked); setClashError(null) }}
                  isInvalid={!!clashError}
                  feedback={clashError}
                  feedbackType="invalid"
                />
              </Alert>
            )}

            {event.cancellable_until && (
              <p className="policy-note mb-0">
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                <span>
                  {willWait
                    ? 'You can leave the waiting list at any time.'
                    : `Free cancellation until ${formatDateTime(event.cancellable_until)}. After that, only the organiser can release your seat.`}
                </span>
              </p>
            )}

            {submitError && <Alert variant="danger" className="mt-3 mb-0">{submitError}</Alert>}

            <div className="d-flex justify-content-between gap-2 mt-4">
              <Button as={Link} to={`/events/${eventId}`} variant="outline-light">Back</Button>
              <Button type="submit" className="btn-brand" disabled={submitting}>
                {submitting ? <Spinner size="sm" animation="border" /> : willWait ? 'Join the waiting list' : 'Confirm registration'}
              </Button>
            </div>
          </Form>
        </Col>

        <Col lg={5}>
          <EventSummary event={event} preview={preview} />
        </Col>
      </Row>
    </>
  )
}

function EventSummary({ event, preview }) {
  const date = dateParts(event.next_session_at)
  const venueName = venueDisplayName(event.venue?.venue_name ?? event.venue?.name)
  return (
    <aside className="panel sticky-lg-top" style={{ top: '1.5rem' }}>
      <EventCover event={event} variant="card" />
      <div className="d-flex gap-3 align-items-start mb-3">
        {date && (
          <div className="mini-date">
            <span className="month">{date.month}</span>
            <span className="day">{date.day}</span>
          </div>
        )}
        <div>
          <p className="fw-semibold mb-1">{event.title}</p>
          <p className="text-secondary small mb-0">
            {event.next_session_at ? `${formatDate(event.next_session_at)}, ${formatTime(event.next_session_at)}` : 'Date to be announced'}
            {venueName !== '—' && <><br />{venueName}</>}
          </p>
        </div>
      </div>

      {preview.outcome === 'confirmed' ? (
        <div className="outcome outcome-confirmed">
          <i className="bi bi-check-circle" />
          <div>
            <p className="fw-semibold mb-0">You'll get a seat</p>
            <p className="small mb-0">
              {preview.seats_left === null ? 'No seat limit.' : `${preview.seats_left} left.`} Your QR ticket is issued as soon as you confirm.
            </p>
          </div>
        </div>
      ) : (
        <div className="outcome outcome-queue">
          <i className="bi bi-hourglass-split" />
          <div>
            <p className="fw-semibold mb-0">You'll be #{preview.projected_position} in the queue</p>
            <p className="small mb-0">
              {preview.queue_frozen
                ? "The event starts within 24 hours, so the waiting list no longer moves by itself. If a seat is free on the day, it's given out at the check-in desk to whoever arrives first."
                : "All seats are taken. If one frees up and you're at the front, it's yours automatically and we'll email you."}
            </p>
          </div>
        </div>
      )}
    </aside>
  )
}
