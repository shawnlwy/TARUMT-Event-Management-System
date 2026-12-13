import { useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import StatusBadge from './StatusBadge'

export default function VenueBookingModal({ event, onClose, onUpdated, notify }) {
  const schedules = event.schedules ?? []
  const [scheduleId, setScheduleId] = useState(() => String(schedules[0]?.id ?? ''))
  const [venueResult, setVenueResult] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const queryKey = `${scheduleId}:${refresh}`
  const result = venueResult?.key === queryKey ? venueResult : null
  const loading = Boolean(scheduleId) && !result
  const venues = result?.venues ?? []
  const [bookings, setBookings] = useState(event.venue_bookings || [])
  const [selectedVenueId, setSelectedVenueId] = useState('')
  const [remarks, setRemarks] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!scheduleId) return
    const controller = new AbortController()
    api.get(`/events/${event.id}/venue-options`, {
      params: { schedule_id: scheduleId },
      signal: controller.signal,
    }).then(({ data }) => {
      setVenueResult({ key: queryKey, venues: data.data })
    }).catch((failure) => {
      if (!controller.signal.aborted) {
        setVenueResult({ key: queryKey, error: getErrorMessage(failure, 'Failed to load venues.') })
      }
    })
    return () => controller.abort()
  }, [event.id, queryKey, scheduleId])

  async function reloadBookings() {
    const { data } = await api.get(`/events/${event.id}`)
    setBookings(data.event?.venue_bookings ?? [])
    setSelectedVenueId('')
    setRefresh((version) => version + 1)
    onUpdated()
  }
  const submitBooking = async (e) => {
    e.preventDefault()
    if (!scheduleId || !venues.some((venue) => String(venue.venue_id) === selectedVenueId)) return
    setError('')
    setSubmitting(true)
    try {
      await api.post(`/events/${event.id}/venue-bookings`, {
        schedule_id: Number(scheduleId),
        venue_id: Number(selectedVenueId),
        remarks: remarks.trim() || null,
      })
      notify('Venue booking submitted for admin approval.')
      setRemarks('')
      await reloadBookings()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to submit venue booking.'))
    } finally {
      setSubmitting(false)
    }
  }

  const cancelBooking = async (bookingId) => {
    setError('')
    try {
      await api.patch(`/venue-bookings/${bookingId}/cancel`)
      notify('Venue booking cancelled.')
      await reloadBookings()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel booking.'))
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Venue Booking — {event.title}</h3>
            <div className="muted">Venue availability includes parent and child bookings.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          <form className="session-box" onSubmit={submitBooking}>
            <strong>Request Venue</strong>
            <div className="form-group">
              <label htmlFor="booking-session">Session</label>
              <select id="booking-session" value={scheduleId} onChange={(e) => {
                setScheduleId(e.target.value)
                setSelectedVenueId('')
                setError('')
              }} disabled={!schedules.length || submitting} required>
                {!schedules.length && <option value="">No scheduled sessions</option>}
                {schedules.map((schedule) => <option key={schedule.id} value={schedule.id}>
                  {schedule.session_title} · {formatDateTime(schedule.start_datetime)}
                </option>)}
              </select>
            </div>
            {result?.error && <p className="alert alert-error" role="alert">{result.error}</p>}
            {result && !result.error && !venues.length && (
              <p className="muted" role="status">No bookable venues are available for this session.</p>
            )}
            <div className="form-row" style={{ alignItems: 'flex-end' }}>
              <div className="form-group">
                <label htmlFor="booking-venue">Venue</label>
                <select id="booking-venue" value={selectedVenueId} onChange={(e) => setSelectedVenueId(e.target.value)}
                  disabled={loading || !venues.length || submitting} required>
                  <option value="">{loading ? 'Loading venues…' : 'Select a venue'}</option>
                  {venues.map((venue) => <option key={venue.venue_id} value={venue.venue_id}>
                    {venue.venue_name} (Cap: {venue.max_capacity ?? '—'})
                  </option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="booking-remarks">Remarks (optional)</label>
                <input id="booking-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Setup notes..." />
              </div>
              <div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={loading || !selectedVenueId || submitting}>
                  {submitting ? 'Booking...' : 'Request Venue'}
                </button>
              </div>
            </div>
          </form>

          <div>
            <h4 style={{ margin: '0 0 0.5rem' }}>Existing Venue Bookings</h4>
            {bookings.length === 0 ? (
              <p className="muted">No venue bookings yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Venue</th>
                      <th>Window</th>
                      <th>Status</th>
                      <th>Remarks</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <strong>{b.venue?.venue_name || `Venue #${b.venue_id}`}</strong>
                        </td>
                        <td className="muted">
                          {formatDateTime(b.start_datetime)} → {formatDateTime(b.end_datetime)}
                        </td>
                        <td>
                          <StatusBadge status={b.status} />
                        </td>
                        <td>{b.remarks || '—'}</td>
                        <td>
                          {['pending', 'approved'].includes(b.status) && (
                            <button className="btn btn-danger btn-sm" onClick={() => cancelBooking(b.id)}>
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
