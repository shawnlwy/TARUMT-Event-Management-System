import { useState } from 'react'
import VenueStatusHistory from './VenueStatusHistory'

const formatDateTime = new Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' })

export function BookingDate({ value }) {
  return value ? <time dateTime={value}>{formatDateTime.format(new Date(value))}</time> : '—'
}

export default function VenueBookingDetails({ booking, onBack }) {
  const [tab, setTab] = useState('details')

  return <>
    <nav className="venue-tabs" aria-label="Booking sections">
      <button type="button" aria-pressed={tab === 'details'} onClick={() => setTab('details')}>Details</button>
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
    </section> : <VenueStatusHistory key={booking.id} endpoint={'/api/venue-bookings/' + booking.id + '/status-changes'} />}
  </>
}
