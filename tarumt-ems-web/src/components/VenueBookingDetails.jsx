/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import api from '../api/client'
import { useAuth } from '../context/useAuth'
import StatusBadge from './StatusBadge'
import VenueStatusHistory from './VenueStatusHistory'

const formatDateTime = new Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' })

export function BookingDate({ value }) {
  return value ? <time dateTime={value}>{formatDateTime.format(new Date(value))}</time> : '—'
}

function LinkedEvent({ eventId, fallbackTitle }) {
  const [event, setEvent] = useState(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/events/' + eventId, {
      headers: { 'X-Request-ID': crypto.randomUUID() },
      signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setEvent(data.event)
    }).catch(() => {
      if (!controller.signal.aborted) setUnavailable(true)
    })
    return () => controller.abort()
  }, [eventId])

  const schedules = [...(event?.schedules ?? [])].sort((a, b) =>
    (a.start_datetime ?? '').localeCompare(b.start_datetime ?? ''))

  return (
    <section className="create-panel venue-create-section" aria-label="Linked event information">
      <dl className="fields venue-details">
        <div><dt>Event Name</dt><dd>{event?.title || fallbackTitle || '—'}</dd></div>
        {event && <>
          <div><dt>Event Status</dt><dd><StatusBadge status={event.status} /></dd></div>
          <div><dt>Category</dt><dd>{event.category?.name ?? '—'}</dd></div>
          <div><dt>Organizer</dt><dd>{event.organizer?.full_name ?? '—'}</dd></div>
          <div><dt>Participant Limit</dt><dd>{event.max_capacity === 0 ? 'Unlimited' : event.max_capacity ?? '—'}</dd></div>
          <div className="wide"><dt>Description</dt><dd>{event.description || '—'}</dd></div>
        </>}
      </dl>
      {!event && <p className="muted" role="status">
        {unavailable ? 'Event details are unavailable.' : 'Loading event details…'}
      </p>}
      {event && <>
        <h3 className="mt-4">Event Schedule</h3>
        <div className="table-wrap">
          <table className="venue-table">
            <thead><tr>
              <th scope="col">Session</th>
              <th scope="col">Setup Starts</th>
              <th scope="col">Starts At</th>
              <th scope="col">Ends At</th>
              <th scope="col">Teardown Ends</th>
            </tr></thead>
            <tbody>{schedules.length ? schedules.map((session) => (
              <tr key={session.id}>
                <th scope="row">{session.session_title || '—'}</th>
                <td><BookingDate value={session.setup_start_datetime} /></td>
                <td><BookingDate value={session.start_datetime} /></td>
                <td><BookingDate value={session.end_datetime} /></td>
                <td><BookingDate value={session.teardown_end_datetime} /></td>
              </tr>
            )) : <tr><td colSpan={5}>No sessions scheduled.</td></tr>}</tbody>
          </table>
        </div>
      </>}
    </section>
  )
}

export default function VenueBookingDetails({ booking, onBack }) {
  const [tab, setTab] = useState('details')
  const { user } = useAuth()
  const canViewEvent = user?.role?.name === 'admin' && Boolean(booking.event_id)

  return <>
    <nav className="venue-tabs" aria-label="Booking sections">
      <button type="button" aria-pressed={tab === 'details'} onClick={() => setTab('details')}>Details</button>
      {canViewEvent && <button type="button" aria-pressed={tab === 'event'} onClick={() => setTab('event')}>Event Details</button>}
      <button type="button" aria-pressed={tab === 'status-history'} onClick={() => setTab('status-history')}>Status History</button>
      {onBack && <button className="ms-auto" type="button" onClick={onBack}>Back to Bookings</button>}
    </nav>
    {tab === 'details' ? <section className="create-panel venue-create-section" aria-label="Booking information">
      <dl className="fields venue-details">
        <div><dt>Booking ID</dt><dd>{booking.id}</dd></div>
        <div><dt>Status</dt><dd className="venue-status-text">{booking.status}</dd></div>
        <div><dt>Event</dt><dd>{booking.event_title || '—'}</dd></div>
        <div><dt>Venue</dt><dd>{booking.venue?.venue_name ?? '—'}</dd></div>
        <div><dt>Starts At</dt><dd><BookingDate value={booking.starts_at} /></dd></div>
        <div><dt>Ends At</dt><dd><BookingDate value={booking.ends_at} /></dd></div>
        <div><dt>Requested By</dt><dd>{booking.requester?.full_name || '—'}</dd></div>
        <div><dt>Approved By</dt><dd>{booking.approver?.full_name || '—'}</dd></div>
        <div><dt>Requested At</dt><dd><BookingDate value={booking.requested_at} /></dd></div>
        <div><dt>Updated At</dt><dd><BookingDate value={booking.updated_at} /></dd></div>
        <div className="wide"><dt>Remarks</dt><dd>{booking.remarks || '—'}</dd></div>
      </dl>
    </section> : tab === 'event' && canViewEvent
      ? <LinkedEvent key={booking.event_id} eventId={booking.event_id} fallbackTitle={booking.event_title} />
      : <VenueStatusHistory key={booking.id} endpoint={'/api/venue-bookings/' + booking.id + '/status-changes'} />}
  </>
}
