/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import PageHeader from '../components/PageHeader'
import EventCover from '../components/EventCover'
import { formatDateTime } from '../lib/format'
import '../styles/admin-directory.css'

const when = (date) => date ? formatDateTime(date) : '—'
const label = (value) => value ? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : '—'

export default function AdminEventDetailsPage() {
  const { eventId } = useParams()
  const [params] = useSearchParams()
  const fromPending = params.get('from') === 'pending'
  const back = '/admin/events?tab=' + (fromPending ? 'pending' : 'events')
  const [response, setResponse] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/events/${eventId}`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResponse({ eventId, event: data.event })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResponse({ eventId, error: getErrorMessage(error, 'Could not load the event.') })
      })
    return () => controller.abort()
  }, [eventId])

  const result = response?.eventId === eventId ? response : null
  const event = result?.event
  const backButton = <Link to={back} className="venue-overview-link">
    {fromPending ? 'Back to Pending Proposals' : 'Back to All Events'}
  </Link>

  if (!event) return <main className="admin-event-detail">
    <PageHeader title="Event Details" actions={backButton} />
    <p role={result?.error ? 'alert' : 'status'}>{result?.error ?? 'Loading event details…'}</p>
  </main>

  const gallery = event.gallery_images ?? []
  const hasCover = Boolean(event.banner_url || event.banner_images?.some((image) => image.image_data))
  const fallbackCover = hasCover ? null : gallery.find((image) => image.image_data)
  const coverEvent = fallbackCover ? { ...event, banner_images: [fallbackCover] } : event
  const galleryImages = gallery.filter((image) => image.id !== fallbackCover?.id)
  const schedules = [...(event.schedules ?? [])].sort((a, b) => (a.start_datetime ?? '').localeCompare(b.start_datetime ?? ''))
  return <main className="admin-event-detail">
    <PageHeader title={event.title || 'Untitled Event'} actions={<>
      {event.requires_registration && <Link className="venue-overview-link" to={`/events/${event.id}/participants?from=admin-events`}>
        <i className="bi bi-people me-1" aria-hidden="true" /> View Participants
      </Link>}
      {backButton}
    </>}>
      <div className="event-detail-pills">
        <span>{label(event.status)}</span>
        {event.category && <span>{event.category.name}</span>}
        {event.series && <span>{event.series.name}{event.edition_label ? ` · ${event.edition_label}` : ''}</span>}
      </div>
    </PageHeader>

    <EventCover key={event.id} event={coverEvent} variant="admin-detail" />
    {(event.cancellation_reason || event.suspension_reason) && <p className="alert alert-warning">
      {event.suspension_reason || event.cancellation_reason}
    </p>}

    <div className="admin-event-detail-grid">
      <section className="event-detail-panel">
        <h2>About This Event</h2>
        <p className="event-detail-description">{event.description || 'No description provided.'}</p>
        <h2>Schedule</h2>
        {schedules.length ? <ol className="event-detail-timeline">
          {schedules.map((session) => <li key={session.id}>
            <h3>{session.session_title || 'Event Session'}</h3>
            <time dateTime={session.start_datetime}>{when(session.start_datetime)}</time>
            <dl className="event-session-times">
              {session.setup_start_datetime && <div><dt>Setup Starts</dt><dd>{when(session.setup_start_datetime)}</dd></div>}
              <div><dt>Session Ends</dt><dd>{when(session.end_datetime)}</dd></div>
              {session.teardown_end_datetime && <div><dt>Teardown Ends</dt><dd>{when(session.teardown_end_datetime)}</dd></div>}
            </dl>
            {session.notes && <p>{session.notes}</p>}
          </li>)}
        </ol> : <p>No sessions scheduled.</p>}
      </section>
      <aside className="event-detail-panel">
        <h2>Event Information</h2>
        <dl className="event-detail-facts">
          <div><dt>Organizer</dt><dd>{event.organizer?.full_name ?? '—'}</dd></div>
          {event.organizer?.faculty && <div><dt>Faculty</dt><dd>{event.organizer.faculty}</dd></div>}
          <div><dt>Venue Requirement</dt><dd>{event.requires_venue === false ? 'Online' : 'Physical Venue'}</dd></div>
          <div><dt>Registration</dt><dd>{event.requires_registration ? 'Required' : 'Open to All'}</dd></div>
          {event.requires_registration && <>
            <div><dt>Capacity</dt><dd>{event.max_capacity ?? 'Unlimited'}</dd></div>
            <div><dt>Registration Deadline</dt><dd>{when(event.registration_deadline)}</dd></div>
          </>}
          <div><dt>Published At</dt><dd>{when(event.published_at)}</dd></div>
          <div><dt>Updated At</dt><dd>{when(event.updated_at)}</dd></div>
        </dl>
      </aside>
      <section className="event-detail-panel">
        <h2>Venue Bookings</h2>
        {event.venue_bookings?.length ? <ul className="event-detail-records">
          {event.venue_bookings.map((booking) => <li key={booking.id}>
            <strong>{booking.venue?.venue_name ?? 'Venue'}</strong>
            <span>{label(booking.status)} · {when(booking.start_datetime)} – {when(booking.end_datetime)}</span>
          </li>)}
        </ul> : <p>No venue bookings.</p>}
      </section>
      <section className="event-detail-panel">
        <h2>Approval History</h2>
        {event.approvals?.length ? <ul className="event-detail-records">
          {event.approvals.map((approval) => <li key={approval.id}>
            <strong>{label(approval.decision)}</strong>
            <span>{approval.admin?.full_name ?? 'Admin'} · {when(approval.decided_at)}</span>
            {approval.remarks && <p>{approval.remarks}</p>}
          </li>)}
        </ul> : <p>No approval decisions yet.</p>}
      </section>
      {event.resource_allocations?.length > 0 && <section className="event-detail-panel">
        <div className="event-detail-section-header">
          <h2>Resource Allocations</h2>
          <Link className="venue-overview-link" to={`/admin/events?tab=events&resourceReview=${event.id}`}>Review Resources</Link>
        </div>
        <ul className="event-detail-records">
          {event.resource_allocations.map((resource) => <li key={resource.id}>
            <strong>{resource.resource?.name ?? 'Resource'}</strong>
            <span>{label(resource.status)} · {resource.quantity_requested} requested{resource.quantity_approved != null && ` · ${resource.quantity_approved} approved`}</span>
          </li>)}
        </ul>
      </section>}
      {galleryImages.length > 0 && <section className="event-detail-panel">
        <h2>Gallery</h2>
        <div className="admin-event-gallery">{galleryImages.map((image) => (
          <figure key={image.id}>
            <img src={image.image_data} alt={image.caption ?? ''} loading="lazy" />
            {image.caption && <figcaption>{image.caption}</figcaption>}
          </figure>
        ))}</div>
      </section>}
    </div>
  </main>
}
