/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 *           2.4 QR Code Ticket Generation
 * Purpose:  Ticket page: QR code, queue position, calendar links, cancel and reissue.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Col, Dropdown, Row, Spinner } from 'react-bootstrap'
import { Link, useLocation, useParams } from 'react-router-dom'
import client from '../api/client'
import Agenda from '../components/Agenda'
import ConfirmDialog from '../components/ConfirmDialog'
import EventCover from '../components/EventCover'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import { markSeen } from '../lib/statusChanges'
import { googleCalendarUrl, outlookCalendarUrl } from '../lib/calendar'
import { downloadFile } from '../lib/download'
import { feedbackUrl, isExternal } from '../lib/feedback'
import { formatDate, formatDateTime, formatTime, timeAgo } from '../lib/format'

const POLL_MS = 10000

/**
 * One registration, start to finish: your place in the queue while you
 * wait (live), the ticket once you have a seat, and what happens if you
 * need to cancel.
 */
export default function RegistrationDetailPage() {
  const { registrationId } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const [registration, setRegistration] = useState(null)
  const [queue, setQueue] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(location.state?.justRegistered ? 'just-registered' : null)
  // What the confirmation page promised — if the last seat went to someone
  // else in the meantime, say so instead of quietly showing a queue place.
  const expectedOutcome = location.state?.expectedOutcome
  const [joinedAt, setJoinedAt] = useState(null)
  const [movedUp, setMovedUp] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const previous = useRef({ position: null, status: null })

  const load = useCallback(async () => {
    try {
      const [regRes, queueRes] = await Promise.all([
        client.get(`/api/registrations/${registrationId}`),
        client.get(`/api/registrations/${registrationId}/queue`),
      ])
      const q = queueRes.data
      const prev = previous.current
      if (prev.position && q.position && q.position < prev.position) {
        setMovedUp({ from: prev.position, to: q.position })
      }
      // Watching the queue when a seat frees up: say so, rather than the
      // page silently turning into a ticket.
      if (prev.status === 'waitlisted' && q.status === 'registered') {
        setNotice('promoted')
        setMovedUp(null)
      }
      if (prev.status === null && q.position) setJoinedAt(q.position)
      previous.current = { position: q.position, status: q.status }
      setRegistration(regRes.data)
      setQueue(q)
      setLastUpdated(Date.now())
      setError(null)
    } catch (err) {
      setError(
        err.response?.status === 403 || err.response?.status === 404
          ? "This registration doesn't exist or isn't yours."
          : "Couldn't refresh your registration. Retrying…",
      )
    }
  }, [registrationId])

  useEffect(() => {
    load()
  }, [load])

  // While you're in line, keep the page live — but only while it's on
  // screen, so a background tab isn't polling.
  // A queue for an event that's over (or cancelled) isn't moving any more.
  const eventOver = registration && (registration.event.status === 'cancelled' || hasEnded(registration.event))
  const live = queue?.status === 'waitlisted' && !eventOver
  useEffect(() => {
    if (!live) return undefined
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [live, load])

  if (error && !registration) {
    return (
      <>
        <PageHeader back={{ to: '/my/registrations', label: 'My registrations' }} title="Registration not available" />
        <Alert variant="danger">{error}</Alert>
      </>
    )
  }
  if (!registration || !queue) return <PageLoading />

  const event = registration.event
  const isOwner = user?.id === registration.user_id

  return (
    <>
      <PageHeader
        back={{ to: '/my/registrations', label: 'My registrations' }}
        title={<Link to={`/events/${event.id}`} className="link-light link-underline-opacity-0 link-underline-opacity-75-hover">{event.title}</Link>}
        subtitle={<>
          {event.schedules?.[0] ? `${formatDate(event.schedules[0].start_datetime)}, ${formatTime(event.schedules[0].start_datetime)}` : 'Date to be announced'}
          {' · '}Registration <span className="registration-code">#{String(registration.id).padStart(5, '0')}</span>
        </>}
        actions={<StatusBadge status={registration.status} position={registration.waitlist_position} />}
      />

      {event.status === 'cancelled' && (
        <Alert variant="danger">
          <strong>This event has been cancelled by the organiser.</strong>
          {event.cancellation_reason && <> Reason: {event.cancellation_reason}</>}
          {registration.status !== 'cancelled' && ' You can remove it from your registrations at any time.'}
        </Alert>
      )}
      {notice === 'just-registered' && (
        <Alert variant={registration.status === 'registered' ? 'success' : 'warning'} dismissible onClose={() => setNotice(null)}>
          {registration.status === 'registered'
            ? "You're registered. Your ticket is below, and a confirmation email is on its way."
            : expectedOutcome === 'confirmed'
              ? `The last seat was taken just before you confirmed, so you've joined the waiting list${joinedAt ? ` at #${joinedAt}` : ''} instead.`
              : `The event is full, so you've joined the waiting list${joinedAt ? ` at #${joinedAt}` : ''}.`}
        </Alert>
      )}
      {notice === 'promoted' && (
        <Alert variant="success" dismissible onClose={() => setNotice(null)}>
          <i className="bi bi-check-circle me-1" /> A seat opened up and it's yours. Your ticket is below.
        </Alert>
      )}
      {movedUp && (
        <Alert variant="info" dismissible onClose={() => setMovedUp(null)}>
          <i className="bi bi-arrow-up-circle me-1" /> You moved up from #{movedUp.from} to #{movedUp.to}.
        </Alert>
      )}
      {error && <Alert variant="warning" className="small">{error}</Alert>}

      <Row className="g-4">
        <Col lg={7}>
          {registration.status === 'registered' && <TicketPanel registration={registration} onChanged={load} isOwner={isOwner} />}
          {registration.status === 'waitlisted' && (eventOver ? (
            <section className="panel mb-4">
              <h2 className="h5 mb-1">{event.status === 'cancelled' ? 'This event was cancelled' : 'This event has ended'}</h2>
              <p className="text-secondary mb-0">
                You were #{registration.waitlist_position} on the waiting list, and no seat opened up for you
                {event.status === 'cancelled' ? ' before it was cancelled.' : ' before it took place.'}
              </p>
            </section>
          ) : (
            <QueuePanel queue={queue} lastUpdated={lastUpdated} registration={registration} onChanged={load} isOwner={isOwner} />
          ))}
          {registration.status === 'cancelled' && <CancelledPanel registration={registration} />}
        </Col>
        <Col lg={5}>
          <section className="panel">
            <EventCover event={event} variant="card" />
            <h2 className="h6 mb-3">Schedule</h2>
            <Agenda
              sessions={event.schedules ?? []}
              attendedIds={registration.status === 'registered' && (event.schedules?.length ?? 0) > 1
                ? new Set((registration.attendance_logs ?? []).map((l) => l.schedule_id))
                : undefined}
            />
          </section>
        </Col>
      </Row>
    </>
  )
}

/** True once the event's last session has finished. */
function hasEnded(event) {
  const ends = (event.schedules ?? []).map((s) => new Date(s.end_datetime).getTime())
  return ends.length > 0 && Math.max(...ends) < Date.now()
}

/* -------------------------------------------------------------------------- */

function QueuePanel({ queue, lastUpdated, registration, onChanged, isOwner }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5000)
    return () => clearInterval(id)
  }, [])

  return (
    <section className="panel queue-panel mb-4" aria-live="polite">
      <div className="d-flex justify-content-between align-items-start gap-3 mb-3">
        <div>
          <p className="text-secondary small mb-1">Your place in line</p>
          <p className="queue-position mb-0">#{queue.position}</p>
          <p className="mb-0">
            {queue.queue_frozen
              ? 'The waiting list has closed.'
              : queue.ahead === 0 ? "You're next. The next seat that frees up is yours." : `${queue.ahead} ${queue.ahead === 1 ? 'person is' : 'people are'} ahead of you.`}
          </p>
        </div>
        <span className="live-indicator small text-secondary">
          <span className="live-dot" aria-hidden="true" /> Live · updated {lastUpdated ? timeAgo(lastUpdated) : '—'}
        </span>
      </div>

      <QueueLine position={queue.position} waiting={queue.waiting_count} />

      <dl className="fact-list compact mt-3 mb-3">
        <div><dt>Seats</dt><dd>{queue.max_capacity ? `${queue.registered_count} of ${queue.max_capacity} confirmed` : `${queue.registered_count} confirmed, no seat limit`}</dd></div>
        <div><dt>In the queue</dt><dd>{queue.waiting_count}</dd></div>
      </dl>

      {queue.queue_frozen ? (
        <Alert variant="warning" className="small mb-3">
          <i className="bi bi-door-open me-1" />
          Seats stopped moving automatically 24 hours before the event{queue.seats_left > 0 ? `, and ${queue.seats_left} ${queue.seats_left === 1 ? 'seat is' : 'seats are'} free right now` : ''}.
          If you can still come, go to the check-in desk with your student ID: free seats are given out there, in the order people arrive.
        </Alert>
      ) : (
        <p className="small text-secondary mb-3">
          When someone with a seat cancels, the person at the front of the line gets it automatically and is emailed.
          {queue.queue_frozen_at && ` This stops at ${formatDateTime(queue.queue_frozen_at)} (24 hours before the event); after that, free seats are given out at the door.`}
          {' '}This page updates by itself, so you can leave it open.
        </p>
      )}

      {isOwner && (
        <CancelButton registration={registration} onDone={onChanged} label="Leave the queue" confirmTitle="Leave the waiting list?"
          confirmText={`You'll lose your place (#${queue.position}). If you change your mind you'll rejoin at the back of the line.`} />
      )}
    </section>
  )
}

/** The line itself: everyone waiting, anonymised, with you highlighted. */
function QueueLine({ position, waiting }) {
  const slots = []
  if (waiting <= 14) {
    for (let i = 1; i <= waiting; i++) slots.push(i)
  } else {
    const keep = new Set([1, 2, waiting, position - 2, position - 1, position, position + 1, position + 2].filter((n) => n >= 1 && n <= waiting))
    let last = 0
    ;[...keep].sort((a, b) => a - b).forEach((n) => {
      if (n - last > 1) slots.push('gap-' + n)
      slots.push(n)
      last = n
    })
  }

  return (
    <div className="queue-line" role="img" aria-label={`Queue of ${waiting}; you are number ${position}`}>
      <span className="queue-door"><i className="bi bi-door-open" /> Seats</span>
      {slots.map((s) =>
        typeof s === 'string' ? (
          <span key={s} className="queue-gap">…</span>
        ) : (
          <span key={s} className={`queue-person ${s === position ? 'me' : s < position ? 'ahead' : 'behind'}`}>
            {s === position ? 'You' : ''}
          </span>
        ),
      )}
    </div>
  )
}

/**
 * Add to calendar: open Google Calendar or Outlook already filled in (one
 * entry per session), or download an .ics file for Apple Calendar and
 * desktop apps (every session in one file).
 */
function AddToCalendar({ registration, schedules, busy, onIcs }) {
  const event = registration.event
  const ticketUrl = `${window.location.origin}/my/registrations/${registration.id}`
  const multi = schedules.length > 1
  const sessionLabel = (s) => `${s.session_title} — ${formatDate(s.start_datetime)}`
  const linkProps = { as: 'a', target: '_blank', rel: 'noopener noreferrer' }

  return (
    <Dropdown>
      <Dropdown.Toggle size="sm" variant="outline-light" id={`calendar-${registration.id}`} disabled={busy}>
        {busy ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-calendar-plus me-1" /> Add to calendar</>}
      </Dropdown.Toggle>
      {/* Fixed positioning so the ticket card's clipped edges don't cut the menu off. */}
      <Dropdown.Menu popperConfig={{ strategy: 'fixed' }} renderOnMount>
        {multi ? (
          <>
            <Dropdown.Header><i className="bi bi-google me-1" /> Google Calendar</Dropdown.Header>
            {schedules.map((s) => (
              <Dropdown.Item key={`g${s.id}`} {...linkProps} href={googleCalendarUrl(event, s, ticketUrl)}>{sessionLabel(s)}</Dropdown.Item>
            ))}
            <Dropdown.Divider />
            <Dropdown.Header><i className="bi bi-microsoft me-1" /> Outlook (school account)</Dropdown.Header>
            {schedules.map((s) => (
              <Dropdown.Item key={`o${s.id}`} {...linkProps} href={outlookCalendarUrl(event, s, ticketUrl)}>{sessionLabel(s)}</Dropdown.Item>
            ))}
          </>
        ) : (
          <>
            <Dropdown.Item {...linkProps} href={googleCalendarUrl(event, schedules[0], ticketUrl)}><i className="bi bi-google me-2" />Google Calendar</Dropdown.Item>
            <Dropdown.Item {...linkProps} href={outlookCalendarUrl(event, schedules[0], ticketUrl)}><i className="bi bi-microsoft me-2" />Outlook (school account)</Dropdown.Item>
          </>
        )}
        <Dropdown.Divider />
        <Dropdown.Item as="button" onClick={onIcs}>
          <i className="bi bi-apple me-2" />Apple Calendar or other app (.ics){multi && ', all sessions'}
        </Dropdown.Item>
      </Dropdown.Menu>
    </Dropdown>
  )
}

function TicketQrImage({ path }) {
  const [image, setImage] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    let imageUrl
    client.get(path, { responseType: 'blob', signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return
      imageUrl = URL.createObjectURL(data)
      setImage(imageUrl)
    }).catch(() => {
      if (!controller.signal.aborted) setImage(false)
    })
    return () => {
      controller.abort()
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [path])

  if (!image) return <p role="status">{image === false ? 'Could not load the check-in QR code.' : 'Loading QR code…'}</p>
  return <img src={image} alt="Check-in QR code" width={160} height={160} />
}
function TicketPanel({ registration, onChanged, isOwner }) {
  const [calendarBusy, setCalendarBusy] = useState(false)
  const [calendarError, setCalendarError] = useState(null)
  const [reissueOpen, setReissueOpen] = useState(false)
  const [reissueBusy, setReissueBusy] = useState(false)
  const [reissueError, setReissueError] = useState(null)
  const [ticketVersion, setTicketVersion] = useState(0) // forces the QR image to reload
  const [reissued, setReissued] = useState(false)
  const schedules = registration.event.schedules ?? []
  const attended = new Set((registration.attendance_logs ?? []).map((l) => l.schedule_id))
  const cutoff = registration.cancellable_until ? new Date(registration.cancellable_until) : null
  const eventCancelled = registration.event.status === 'cancelled'
  const canCancel = isOwner && attended.size === 0 && (eventCancelled || !cutoff || cutoff > new Date())

  async function downloadCalendar() {
    setCalendarBusy(true)
    setCalendarError(null)
    try {
      await downloadFile(`/api/registrations/${registration.id}/calendar.ics`, `event-${registration.event_id}.ics`)
    } catch {
      setCalendarError("A calendar file couldn't be made for this event. It may not have a date yet.")
    } finally {
      setCalendarBusy(false)
    }
  }

  async function reissue() {
    setReissueBusy(true)
    setReissueError(null)
    try {
      await client.post(`/api/registrations/${registration.id}/reissue`)
      setReissueOpen(false)
      setTicketVersion((v) => v + 1)
      setReissued(true)
    } catch (err) {
      setReissueError(err.response?.data?.message ?? "A new ticket couldn't be issued. Try again.")
    } finally {
      setReissueBusy(false)
    }
  }

  return (
    <section className="ticket-row ticket-pass mb-4">
      <div className="ticket-body">
        <p className="text-secondary small mb-1">Your ticket</p>
        <h2 className="h5 mb-3">{registration.event.title}</h2>
        <dl className="fact-list compact mb-3">
          <div><dt>Holder</dt><dd>{registration.user?.full_name ?? 'You'}</dd></div>
          {schedules.length <= 1 && (
            <div><dt>Check-in</dt><dd>{attended.size > 0 ? 'Checked in' : hasEnded(registration.event) ? "Didn't check in" : 'Not checked in yet'}</dd></div>
          )}
        </dl>
        {isOwner && <FeedbackPrompt registration={registration} />}
        <div className="d-flex flex-wrap gap-2">
          {isOwner && schedules.length > 0 && !hasEnded(registration.event) && !eventCancelled && (
            <AddToCalendar registration={registration} schedules={schedules} busy={calendarBusy} onIcs={downloadCalendar} />
          )}
          {isOwner && attended.size === 0 && !hasEnded(registration.event) && registration.event.status !== 'cancelled' && (
            <Button size="sm" variant="outline-light" onClick={() => { setReissueError(null); setReissueOpen(true) }}>
              <i className="bi bi-arrow-repeat me-1" /> Get a new ticket
            </Button>
          )}
          {canCancel && (
            <CancelButton registration={registration} onDone={onChanged} label="Cancel registration" confirmTitle="Cancel your registration?"
              confirmText="Your seat will go to the next person on the waiting list. You can register again later only if seats are still available." />
          )}
        </div>
        {calendarError && <Alert variant="danger" className="small mt-3 mb-0">{calendarError}</Alert>}
        {reissued && <Alert variant="success" className="small mt-3 mb-0">New ticket issued. Your old QR code no longer works.</Alert>}
        <ConfirmDialog
          show={reissueOpen}
          title="Get a new ticket?"
          confirmLabel="Get a new ticket"
          cancelLabel="Keep this ticket"
          variant="brand"
          busy={reissueBusy}
          error={reissueError}
          onConfirm={reissue}
          onCancel={() => setReissueOpen(false)}
        >
          Use this if someone else has a copy of your QR code (for example, a screenshot you shared). Your current QR code stops
          working straight away and a new one replaces it. Your seat doesn't change.
        </ConfirmDialog>
        <CancellationPolicy registration={registration} attended={attended.size > 0} cutoff={cutoff} />
      </div>
      <div className="ticket-stub">
        <div className="qr-frame">
          <TicketQrImage key={ticketVersion} path={`/api/registrations/${registration.id}/qr-code?v=${ticketVersion}`} />
        </div>
        <span className="registration-code">#{String(registration.id).padStart(5, '0')}</span>
      </div>
    </section>
  )
}

/**
 * After the event, the next step for someone who came: Module 5's feedback
 * form. Shown only when Module 5 has a form open for this event and this
 * person attended (the API decides both).
 */
function FeedbackPrompt({ registration }) {
  const fb = registration.feedback
  if (!fb || (!fb.available && !fb.submitted)) return null

  if (fb.submitted) {
    return (
      <p className="small text-secondary mb-3">
        <i className="bi bi-chat-square-heart me-1" /> Feedback sent. Thank you for telling the organiser how it went.
      </p>
    )
  }

  const url = feedbackUrl(registration.event_id)
  const label = <><i className="bi bi-chat-square-text me-1" /> Give feedback</>

  return (
    <div className="mb-3">
      <p className="small mb-2">
        How was {registration.event.title}? Your feedback goes to the organiser.
        {fb.closes_at && ` Open until ${formatDateTime(fb.closes_at)}.`}
      </p>
      {isExternal(url)
        ? <Button as="a" href={url} size="sm" className="btn-brand">{label}</Button>
        : <Button as={Link} to={url} size="sm" className="btn-brand">{label}</Button>}
    </div>
  )
}

/** The cancellation rule, stated with the exact deadline rather than "X hours before". */
function CancellationPolicy({ registration, attended, cutoff }) {
  let text
  if (attended) {
    text = "You've checked in, so this registration can no longer be cancelled."
  } else if (registration.event.status === 'cancelled') {
    text = 'The event was cancelled, so you can remove this registration at any time.'
  } else if (!cutoff) {
    text = 'You can cancel at any time until the event is scheduled.'
  } else if (cutoff > new Date()) {
    text = `Free cancellation until ${formatDateTime(cutoff)} (${registration.cancellation_cutoff_hours} hours before the event).`
  } else {
    text = `Cancellations closed on ${formatDateTime(cutoff)}. If you can't attend, contact the organiser${registration.event.organizer?.email ? ` at ${registration.event.organizer.email}` : ''} so they can release your seat.`
  }
  return (
    <p className="policy-note mt-3 mb-0">
      <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
      <span>{text}</span>
    </p>
  )
}

function CancelledPanel({ registration }) {
  return (
    <section className="panel mb-4">
      <h2 className="h5 mb-1">This registration was cancelled</h2>
      <p className="text-secondary mb-3">{formatDateTime(registration.cancelled_at)}</p>
      <Button as={Link} to={`/events/${registration.event_id}`} variant="outline-light">See the event</Button>
    </section>
  )
}

function CancelButton({ registration, onDone, label, confirmTitle, confirmText }) {
  const { user } = useAuth()
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function cancel() {
    setBusy(true)
    setError(null)
    try {
      await client.delete(`/api/registrations/${registration.id}`)
      // Their own doing — not something to announce back to them.
      markSeen(user.id, 'reg', registration.id, 'cancelled')
      setShow(false)
      onDone()
    } catch (err) {
      setError(err.response?.data?.message ?? "That didn't go through. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button size="sm" variant="outline-danger" onClick={() => { setError(null); setShow(true) }}>{label}</Button>
      <ConfirmDialog
        show={show}
        title={confirmTitle}
        confirmLabel={label}
        busy={busy}
        error={error}
        onConfirm={cancel}
        onCancel={() => setShow(false)}
      >
        {confirmText}
      </ConfirmDialog>
    </>
  )
}
