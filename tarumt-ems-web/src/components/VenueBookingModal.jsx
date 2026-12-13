/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'
import StatusBadge from './StatusBadge'
import { venueDetailHref } from '../lib/venueLinks'

// Bookings in these states block a new request for the same event.
const ACTIVE_BOOKING_STATUSES = ['pending', 'approved']

/**
 * One venue for the whole event. The booking window is the event's setup start to teardown end,
 * so the organizer only chooses a venue and a remark.
 */
export default function VenueBookingModal({ event, onClose, onUpdated, notify }) {
  const { confirm } = useUi()
  const [bookings, setBookings] = useState(event.venue_bookings || [])
  const activeBooking = bookings.find((b) => ACTIVE_BOOKING_STATUSES.includes(b.status))
  const hasActiveBooking = Boolean(activeBooking)

  const [venues, setVenues] = useState([])
  const [bookingWindow, setBookingWindow] = useState(null)
  const windowStart = activeBooking?.start_datetime ?? bookingWindow?.starts_at
  const windowEnd = activeBooking?.end_datetime ?? bookingWindow?.ends_at
  const hasWindow = Boolean(windowStart && windowEnd)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [remarks, setRemarks] = useState('')
  const [requestingVenueId, setRequestingVenueId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (hasActiveBooking) return undefined
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    setBookingWindow(null)
    setVenues([])
    api.get(`/venues/events/${event.id}/options`, {
      headers: { 'X-Request-ID': crypto.randomUUID() },
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        setBookingWindow(data.booking_window)
        setVenues(data.data ?? [])
      })
      .catch((failure) => {
        if (controller.signal.aborted) return
        setVenues([])
        setLoadError(getErrorMessage(failure, 'Failed to load venues.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [event.id, hasActiveBooking, reloadKey])

  async function refreshEvent() {
    const { data } = await api.get(`/events/${event.id}`)
    setBookings(data.event?.venue_bookings ?? [])
    setReloadKey((version) => version + 1)
    onUpdated()
  }

  const requestVenue = async (venue) => {
    setError('')
    const confirmed = await confirm({
      title: 'Request Venue',
      message: `Request ${venue.venue_name} for the whole event, from ${formatDateTime(windowStart)} to ${formatDateTime(windowEnd)}?`,
      confirmLabel: 'Request Venue',
    })
    if (!confirmed) return

    setRequestingVenueId(venue.venue_id)
    try {
      await api.post(`/events/${event.id}/venue-bookings`, {
        venue_id: venue.venue_id,
        remarks: remarks.trim() || null,
      })
      notify('Venue booking submitted for admin approval.')
      setRemarks('')
      await refreshEvent()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to submit venue booking.'))
    } finally {
      setRequestingVenueId(null)
    }
  }

  const cancelBooking = async (booking) => {
    setError('')
    const confirmed = await confirm({
      title: 'Cancel Venue Booking',
      message: `Cancel the venue booking for ${booking.venue?.venue_name || 'this venue'}?`,
      confirmLabel: 'Cancel Booking',
      danger: true,
    })
    if (!confirmed) return

    try {
      await api.patch(`/venue-bookings/${booking.id}/cancel`)
      notify('Venue booking cancelled.')
      await refreshEvent()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel booking.'))
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Venue Booking — {event.title || 'Untitled Draft'}</h3>
            <div className="muted">One venue covers the whole event, including setup and teardown.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <div className="session-box venue-window">
            <strong>Booking window (automatic)</strong>
            {hasWindow ? (
              <p style={{ margin: 0 }}>
                {formatDateTime(windowStart)} <span className="muted">→</span> {formatDateTime(windowEnd)}
              </p>
            ) : (
              <p role={loadError ? 'alert' : 'status'} className={loadError ? 'alert alert-error' : 'muted'}>
                {loadError || 'Checking event booking window…'}
              </p>
            )}
          </div>

          {hasActiveBooking ? (
            <div className="session-box">
              <strong>Venue already requested</strong>
              <p className="muted" style={{ margin: 0 }}>
                This event already has a {activeBooking.status} booking for {activeBooking.venue?.venue_name || 'a venue'}.
                Cancel it below before requesting a different venue.
              </p>
            </div>
          ) : hasWindow && (
            <div className="session-box">
              <div className="form-group">
                <label htmlFor="venue-remarks">Remarks for the venue request (optional)</label>
                <input
                  id="venue-remarks"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Needs stage and sound system"
                />
              </div>

              <strong>Available venues for the whole event</strong>
              {loading && <p className="muted" role="status">Loading available venues…</p>}
              {loadError && <p className="alert alert-error" role="alert">{loadError}</p>}
              {!loading && !loadError && venues.length === 0 && (
                <p className="muted" role="status">
                  No venue is free for the whole event window. Try changing the setup or teardown times.
                </p>
              )}

              <ul className="venue-option-list">
                {venues.map((venue) => (
                  <li key={venue.venue_id} className="venue-option">
                    <div className="venue-option-info">
                      <strong>{venue.venue_name}</strong>
                      <span className="muted">
                        Capacity {venue.max_capacity ?? '—'}
                        {venue.floor ? ` · Floor ${venue.floor}` : ''}
                      </span>
                    </div>
                    <div className="venue-option-actions">
                      <Link className="btn btn-secondary btn-sm" to={venueDetailHref(venue.venue_id, windowStart, windowEnd)} target="_blank" rel="noreferrer">
                        View details
                      </Link>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={requestingVenueId !== null}
                        onClick={() => requestVenue(venue)}
                      >
                        {requestingVenueId === venue.venue_id ? 'Requesting…' : 'Request this venue'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h4 style={{ margin: '0 0 0.5rem' }}>Venue Bookings</h4>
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
                      <th>Actions</th>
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
                          <div className="venue-row-actions">
                            <Link className="btn btn-secondary btn-sm" to={venueDetailHref(b.venue_id, b.start_datetime, b.end_datetime)} target="_blank" rel="noreferrer">
                              View venue
                            </Link>
                            {ACTIVE_BOOKING_STATUSES.includes(b.status) && (
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => cancelBooking(b)}>
                                Cancel
                              </button>
                            )}
                          </div>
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
