import { useEffect, useState } from 'react'
import axios from '../api/client'
import { bookingSlotMinutes, bookingTimes, bookingTimeValue, clockLabel } from '../lib/venueBookingTimes'
import FeedbackDialog from './FeedbackDialog'

export default function VenueBookingForm({ initialVenueId, onCancel, onCreated }) {
  const [venues, setVenues] = useState(null)
  const [venueId, setVenueId] = useState(initialVenueId)
  const [loadError, setLoadError] = useState(false)
  const [start, setStart] = useState(bookingTimes[0])
  const [end, setEnd] = useState(bookingTimes[1])
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState([])

  useEffect(() => {
    const controller = new AbortController()
    axios.get('/api/venues', { signal: controller.signal })
      .then(({ data }) => setVenues(data))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true)
      })
    return () => controller.abort()
  }, [])

  const available = venues?.filter((venue) => venue.is_bookable && venue.status === 'active') ?? []
  const selected = available.find((venue) => String(venue.venue_id) === venueId)
  const unavailable = venueId && !selected

  async function createBooking(event) {
    event.preventDefault()
    if (!selected || saving) return
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    setErrors([])
    try {
      const { data } = await axios.post('/api/venue-bookings', {
        venue_id: selected.venue_id,
        event_id: fields.get('event_id') || null,
        starts_at: fields.get('booking_date') + 'T' + bookingTimeValue(start),
        ends_at: fields.get('booking_date') + 'T' + bookingTimeValue(end),
        remarks: fields.get('remarks') || null,
      })
      onCreated(data)
    } catch (error) {
      const response = error.response
      setErrors(response?.data?.errors ? Object.values(response.data.errors).flat()
        : [response?.status === 409 ? response.data.message : 'Could not create the booking. Please try again.'])
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="venue-create" onSubmit={createBooking}>
      <fieldset className="create-panel venue-create-section" disabled={saving || !venues} aria-labelledby="create-booking-details">
        <h2 id="create-booking-details">Booking Details</h2>
        {loadError && <p role="alert">Could not load venues.</p>}
        {venues && !available.length && <p role="status">No venues are available for booking.</p>}
        <div className="fields">
          <label>Venue
            <select value={venueId} required onChange={(event) => setVenueId(event.target.value)}>
              <option value="">Select a venue</option>
              {unavailable && <option value={venueId} disabled>{venues ? 'Selected venue is unavailable' : 'Loading selected venue…'}</option>}
              {available.map((venue) => (
                <option key={venue.venue_id} value={venue.venue_id}>{venue.venue_code} — {venue.venue_name}</option>
              ))}
            </select>
          </label>
          <label><span>Event ID <small className="optional">(optional)</small></span>
            <input type="number" name="event_id" min="1" step="1" />
          </label>
          <label className="wide">Booking Date<input type="date" name="booking_date" required /></label>
          <label>Start Time
            <select value={start} onChange={(event) => {
              const time = Number(event.target.value)
              setStart(time)
              if (end <= time) setEnd(time + bookingSlotMinutes)
            }}>
              {bookingTimes.slice(0, -1).map((time) => <option key={time} value={time}>{clockLabel(time)}</option>)}
            </select>
          </label>
          <label>End Time
            <select value={end} onChange={(event) => setEnd(Number(event.target.value))}>
              {bookingTimes.filter((time) => time > start).map((time) => <option key={time} value={time}>{clockLabel(time)}</option>)}
            </select>
          </label>
          <label className="wide"><span>Remarks <small className="optional">(optional)</small></span>
            <textarea name="remarks" maxLength={16000} />
          </label>
        </div>
      </fieldset>
      <div className="venue-create-actions">
        <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
        <button className="primary" type="submit" disabled={!selected || saving}>{saving ? 'Creating…' : 'Create Booking'}</button>
      </div>
      {errors.length > 0 && <FeedbackDialog variant="error" messages={errors} onClose={() => setErrors([])} />}
    </form>
  )
}
