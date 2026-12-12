const formatDateTime = new Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' })

export function BookingDate({ value }) {
  return value ? <time dateTime={value}>{formatDateTime.format(new Date(value))}</time> : '—'
}

export default function VenueBookingDetails({ booking, onBack }) {
    return <section className="create-panel venue-create-section" aria-labelledby="booking-detail-title">
      <div className="venue-create-heading">
        <h2 id="booking-detail-title">Booking Details</h2>
        <button type="button" onClick={onBack}>Back to Bookings</button>
      </div>
      <dl className="fields venue-details">
        <div><dt>Booking ID</dt><dd>{booking.id}</dd></div>
        <div><dt>Status</dt><dd className="venue-status-text">{booking.status}</dd></div>
        <div><dt>Event</dt><dd>{booking.event_title}</dd></div>
        <div><dt>Venue</dt><dd>{booking.venue?.venue_name ?? '—'}</dd></div>
        <div><dt>Starts At</dt><dd><BookingDate value={booking.starts_at} /></dd></div>
        <div><dt>Ends At</dt><dd><BookingDate value={booking.ends_at} /></dd></div>
        <div><dt>Requested By ID</dt><dd>{booking.requester?.id ?? '—'}</dd></div>
        <div><dt>Requested By Name</dt><dd>{booking.requester?.full_name ?? '—'}</dd></div>
        <div><dt>Approved By ID</dt><dd>{booking.approver?.id ?? '—'}</dd></div>
        <div><dt>Approved By Name</dt><dd>{booking.approver?.full_name ?? '—'}</dd></div>
        <div><dt>Requested At</dt><dd><BookingDate value={booking.requested_at} /></dd></div>
        <div><dt>Updated At</dt><dd><BookingDate value={booking.updated_at} /></dd></div>
        <div className="wide"><dt>Remarks</dt><dd>{booking.remarks || '—'}</dd></div>
      </dl>
    </section>
}
