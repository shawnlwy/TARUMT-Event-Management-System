import { useCallback, useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import EventDetailModal from '../components/EventDetailModal'
import EventFormModal from '../components/EventFormModal'
import EventImagesModal from '../components/EventImagesModal'
import EventStaffModal from '../components/EventStaffModal'
import ResourceBookingModal from '../components/ResourceBookingModal'
import VenueBookingModal from '../components/VenueBookingModal'
import StatusBadge from '../components/StatusBadge'

export default function OrganizerEventsPage({ notify }) {
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [seriesList, setSeriesList] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)

  const [detailEvent, setDetailEvent] = useState(null)
  const [formModal, setFormModal] = useState(null) // null | { event?: obj }
  const [resourceEvent, setResourceEvent] = useState(null)
  const [imagesEvent, setImagesEvent] = useState(null)
  const [staffEvent, setStaffEvent] = useState(null)
  const [venueEvent, setVenueEvent] = useState(null)

  const fetchMyEvents = useCallback(async () => {
    try {
      const params = { per_page: 20 }
      if (statusFilter) params.status = statusFilter
      const { data } = await api.get('/my-events', { params })
      setEvents(data.data || [])
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load your events.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, notify])

  useEffect(() => {
    let active = true
    const params = { per_page: 20 }
    if (statusFilter) params.status = statusFilter
    api
      .get('/my-events', { params })
      .then(({ data }) => {
        if (active) setEvents(data.data || [])
      })
      .catch((err) => {
        if (active) notify(getErrorMessage(err, 'Failed to load your events.'), 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [statusFilter, notify])

  useEffect(() => {
    api.get('/categories').then(({ data }) => setCategories(data.data || [])).catch(() => {})
    api.get('/series').then(({ data }) => setSeriesList(data.data || [])).catch(() => {})
  }, [])

  const runAction = async (method, url, payload, successMsg) => {
    try {
      await api[method](url, payload)
      notify(successMsg)
      fetchMyEvents()
    } catch (err) {
      notify(getErrorMessage(err, 'Action failed.'), 'error')
    }
  }

  const handleDeleteDraft = (ev) => {
    if (!window.confirm(`Permanently delete draft "${ev.title}"? This cannot be undone.`)) return
    runAction('delete', `/events/${ev.id}`, undefined, 'Draft event deleted.')
  }

  const handleCancel = (ev) => {
    const reason = window.prompt('Enter cancellation reason (min 10 characters):')
    if (!reason) return
    runAction('patch', `/events/${ev.id}/cancel`, { cancellation_reason: reason }, 'Event cancelled.')
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Events</h1>
          <p className="page-subtitle">
            Stage 1: Propose &amp; get event approved. Stage 2: Book &amp; return resources after approval.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setFormModal({ event: null })}>
          + Propose Event
        </button>
      </div>

      <div className="card filter-bar">
        <div className="form-group" style={{ maxWidth: 240 }}>
          <label>Filter by Status</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="revision_requested">Revision Requested</option>
            <option value="approved">Approved</option>
            <option value="published">Published</option>
            <option value="completed">Completed</option>
            <option value="suspended">Suspended</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="card empty-state">Loading your events...</div>
      ) : events.length === 0 ? (
        <div className="card empty-state">No events found. Click "+ Propose Event" to get started.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {events.map((ev) => {
            const canEdit = ['draft', 'revision_requested'].includes(ev.status)
            const canDelete = ev.status === 'draft'
            const canUnsubmit = ev.status === 'pending_approval'
            const canPublish = ev.status === 'approved'
            const canBookResources = ['approved', 'published', 'suspended'].includes(ev.status)
            const canComplete = ['approved', 'published'].includes(ev.status)
            const canCancel = ['pending_approval', 'revision_requested', 'approved', 'published'].includes(ev.status)

            return (
              <div key={ev.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                  <div>
                    <div className="actions-row" style={{ marginBottom: '0.3rem' }}>
                      <StatusBadge status={ev.status} />
                      {ev.category?.name && <span className="badge badge-indigo">{ev.category.name}</span>}
                      {ev.series?.name && <span className="badge badge-slate">{ev.series.name}</span>}
                    </div>
                    <h3 style={{ margin: 0 }}>{ev.title || '(Untitled Draft)'}</h3>
                    {ev.schedules?.[0] && (
                      <div className="muted" style={{ marginTop: '0.2rem' }}>
                        First session: {formatDateTime(ev.schedules[0].start_datetime)} ({ev.schedules.length} session
                        {ev.schedules.length > 1 ? 's' : ''})
                      </div>
                    )}
                  </div>

                  <div className="actions-row">
                    <button className="btn btn-secondary btn-sm" onClick={() => setDetailEvent(ev)}>
                      Details
                    </button>
                    {ev.status !== 'cancelled' && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setImagesEvent(ev)}>
                        Images ({(ev.banner_images?.length || 0) + (ev.gallery_images?.length || 0)})
                      </button>
                    )}
                    {canEdit && (
                      <>
                        <button className="btn btn-secondary btn-sm" onClick={() => setFormModal({ event: ev })}>
                          Edit
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => runAction('patch', `/events/${ev.id}/submit`, {}, 'Submitted for admin approval.')}
                        >
                          Submit
                        </button>
                      </>
                    )}
                    {canUnsubmit && (
                      <button
                        className="btn btn-warning btn-sm"
                        onClick={() => runAction('patch', `/events/${ev.id}/unsubmit`, {}, 'Event withdrawn back to draft.')}
                      >
                        Unsubmit
                      </button>
                    )}
                    {canPublish && (
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => runAction('patch', `/events/${ev.id}/publish`, {}, 'Event published!')}
                      >
                        Publish
                      </button>
                    )}
                    {['approved', 'published'].includes(ev.status) && ev.requires_venue !== false && (
                      <button className="btn btn-primary btn-sm" onClick={() => setVenueEvent(ev)}>
                        Venue ({ev.venue_bookings?.length || 0})
                      </button>
                    )}
                    {canBookResources && (
                      <button className="btn btn-primary btn-sm" onClick={() => setResourceEvent(ev)}>
                        Resources ({ev.resource_allocations?.length || 0})
                      </button>
                    )}
                    {['approved', 'published', 'completed'].includes(ev.status) && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setStaffEvent(ev)}>
                        Staff ({ev.staff?.length || 0})
                      </button>
                    )}
                    {canComplete && (
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => runAction('patch', `/events/${ev.id}/complete`, {}, 'Event marked as completed!')}
                      >
                        Complete Event
                      </button>
                    )}
                    {canDelete && (
                      <button className="btn btn-danger btn-sm" onClick={() => handleDeleteDraft(ev)}>
                        Delete Draft
                      </button>
                    )}
                    {canCancel && (
                      <button className="btn btn-danger btn-sm" onClick={() => handleCancel(ev)}>
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {detailEvent && <EventDetailModal event={detailEvent} onClose={() => setDetailEvent(null)} />}

      {formModal && (
        <EventFormModal
          event={formModal.event}
          categories={categories}
          seriesList={seriesList}
          notify={notify}
          onClose={() => setFormModal(null)}
          onSaved={() => {
            setFormModal(null)
            fetchMyEvents()
          }}
        />
      )}

      {resourceEvent && (
        <ResourceBookingModal
          event={resourceEvent}
          notify={notify}
          onClose={() => setResourceEvent(null)}
          onUpdated={fetchMyEvents}
        />
      )}

      {imagesEvent && (
        <EventImagesModal
          event={imagesEvent}
          notify={notify}
          onClose={() => setImagesEvent(null)}
          onUpdated={fetchMyEvents}
        />
      )}

      {staffEvent && (
        <EventStaffModal
          event={staffEvent}
          notify={notify}
          onClose={() => setStaffEvent(null)}
          onUpdated={fetchMyEvents}
        />
      )}

      {venueEvent && (
        <VenueBookingModal
          event={venueEvent}
          notify={notify}
          onClose={() => setVenueEvent(null)}
          onUpdated={fetchMyEvents}
        />
      )}
    </div>
  )
}
