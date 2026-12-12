import { useCallback, useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import StatusBadge from './StatusBadge'

export default function VenueBookingModal({ event, onClose, onUpdated, notify }) {
  const [venues, setVenues] = useState([])
  const [bookings, setBookings] = useState(event.venue_bookings || [])
  const [selectedVenueId, setSelectedVenueId] = useState('')
  const [remarks, setRemarks] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    try {
      const [vRes, evRes] = await Promise.all([
        api.get('/venues', { params: { event_id: event.id } }),
        api.get(`/events/${event.id}`),
      ])
      const list = vRes.data.data || []
      setVenues(list)
      setBookings(evRes.data.event?.venue_bookings || [])
      const firstAvail = list.find((v) => v.is_available !== false)
      setSelectedVenueId(firstAvail ? String(firstAvail.venue_id) : '')
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load venues.'))
    } finally {
      setLoading(false)
    }
  }, [event.id])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/venues', { params: { event_id: event.id } }),
      api.get(`/events/${event.id}`),
    ])
      .then(([vRes, evRes]) => {
        if (!active) return
        const list = vRes.data.data || []
        setVenues(list)
        setBookings(evRes.data.event?.venue_bookings || [])
        const firstAvail = list.find((v) => v.is_available !== false)
        setSelectedVenueId(firstAvail ? String(firstAvail.venue_id) : '')
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Failed to load venues.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [event.id])

  const submitBooking = async (e) => {
    e.preventDefault()
    if (!selectedVenueId) return
    setError('')
    setSubmitting(true)
    try {
      await api.post(`/events/${event.id}/venue-bookings`, {
        venue_id: Number(selectedVenueId),
        remarks: remarks.trim() || null,
      })
      notify('Venue booking submitted for admin approval.')
      setRemarks('')
      await loadData()
      onUpdated()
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
      await loadData()
      onUpdated()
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
            <div className="muted">Checks active/bookable status, hierarchy (parent &amp; child venues), and approved overlaps.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          {loading ? (
            <div className="empty-state">Loading venues...</div>
          ) : (
            <>
              <form className="session-box" onSubmit={submitBooking}>
                <strong>Request Venue (Uses Event Schedule Window)</strong>
                <div className="form-row" style={{ alignItems: 'flex-end' }}>
                  <div className="form-group">
                    <label>Venue</label>
                    <select value={selectedVenueId} onChange={(e) => setSelectedVenueId(e.target.value)} required>
                      <option value="">Select a venue</option>
                      {venues.map((v) => (
                        <option key={v.venue_id} value={v.venue_id} disabled={v.is_available === false}>
                          {v.venue_name} (Cap: {v.max_capacity ?? '—'})
                          {v.is_available === false ? ' — UNAVAILABLE' : ' — Available'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Remarks (optional)</label>
                    <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Setup notes..." />
                  </div>
                  <div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!selectedVenueId || submitting}>
                      {submitting ? 'Booking...' : 'Request Venue'}
                    </button>
                  </div>
                </div>
                {venues.some((v) => v.is_available === false) && (
                  <div className="muted">
                    Unavailable venues:{' '}
                    {venues
                      .filter((v) => v.is_available === false)
                      .map((v) => `${v.venue_name} (${v.conflict_reason})`)
                      .join(' | ')}
                  </div>
                )}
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
            </>
          )}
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
