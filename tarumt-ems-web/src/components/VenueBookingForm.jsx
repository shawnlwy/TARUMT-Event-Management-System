/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import axios from '../api/client'
import { bookingDateTime, bookingTimes, clockLabel } from '../lib/venueBookingTimes'
import FeedbackDialog from './FeedbackDialog'

export default function VenueBookingForm({ initialVenueId, onCancel, onCreated }) {
  const [venues, setVenues] = useState(null)
  const [venueId, setVenueId] = useState(() => /^\d+$/.test(initialVenueId) ? 'VN' + initialVenueId.padStart(3, '0') : initialVenueId)
  const [loadError, setLoadError] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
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

  const idMatch = /^(?:VN)?([0-9]+)$/i.exec(venueId.trim())
  const selected = idMatch ? venues?.find((venue) => venue.venue_id === Number(idMatch[1])) : undefined
  const canBook = Boolean(selected?.is_bookable && selected.status === 'active')
  const sameDay = !endDate || endDate === startDate
  const endTimes = sameDay ? bookingTimes.filter((time) => time > start) : bookingTimes
  const endTime = endTimes.includes(end) ? end : endTimes[0]
  const periodReady = Boolean(startDate && endDate && endDate >= startDate && endTime !== undefined)
  async function createBooking(event) {
    event.preventDefault()
    if (!canBook || !periodReady || saving) return
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    setErrors([])
    try {
      const { data } = await axios.post('/api/venue-bookings', {
        venue_id: selected.venue_id,
        event_id: fields.get('event_id') || null,
        starts_at: bookingDateTime(startDate, start),
        ends_at: bookingDateTime(endDate, endTime),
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

        <div className="fields booking-create-fields">
          <label>Venue ID
            <input type="text" value={venueId} placeholder="e.g. VN001" required
              aria-invalid={Boolean(venues && venueId.trim() && !canBook)}
              aria-describedby="booking-venue-match"
              onChange={(event) => setVenueId(event.target.value)} />
            <small id="booking-venue-match" className="optional booking-venue-hint" aria-live="polite">
              {venueId.trim() && venues && (selected ? canBook ? selected.venue_name : selected.venue_name + ' is not bookable.' : 'Venue ID not found.')}
            </small>
          </label>
          <label><span>Event ID <small className="optional">(optional)</small></span>
            <input type="number" name="event_id" min="1" step="1" />
          </label>
          <label>Start Date
            <input type="date" value={startDate} required onChange={(event) => {
              const date = event.target.value
              setStartDate(date)
              if (!endDate || endDate < date) setEndDate(date)
            }} />
          </label>
          <label>Start Time
            <select value={start} onChange={(event) => setStart(Number(event.target.value))}>
              {bookingTimes.map((time) => <option key={time} value={time}>{clockLabel(time)}</option>)}
            </select>
          </label>
          <label>End Date
            <input type="date" value={endDate} min={startDate || undefined} required
              onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <label>End Time
            <select value={endTime ?? ''} disabled={!endTimes.length} onChange={(event) => setEnd(Number(event.target.value))}>
              {!endTimes.length && <option value="">Select a later date</option>}
              {endTimes.map((time) => <option key={time} value={time}>{clockLabel(time)}</option>)}
            </select>
          </label>
          <label className="wide"><span>Remarks <small className="optional">(optional)</small></span>
            <textarea name="remarks" maxLength={16000} />
          </label>
        </div>
      </fieldset>
      <div className="venue-create-actions">
        <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
        <button className="primary" type="submit" disabled={!canBook || !periodReady || saving}>{saving ? 'Creating…' : 'Create Booking'}</button>
      </div>
      {errors.length > 0 && <FeedbackDialog variant="error" messages={errors} onClose={() => setErrors([])} />}
    </form>
  )
}
