import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AdminEventCategories, AdminEventProposals, AdminEventVenueBookings, ReviewDialog } from '../components/AdminEventSections'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import EventDetailModal from '../components/EventDetailModal'
import StatusBadge from '../components/StatusBadge'
import AdminEventDirectory from '../components/AdminEventDirectory'
import AdminEventStatusChanges from '../components/AdminEventStatusChanges'
import PageHeader from '../components/PageHeader'
import { useUi } from '../context/useUi'
import '../styles/venue.css'
import '../styles/admin-directory.css'
import '../styles/event-planning.css'

const eventSections = [
  ['categories', 'Categories'],
  ['events', 'All Events'],
  ['pending', 'Pending Proposals'],
  ['venues', 'Venue Bookings'],
  ['status-changes', 'Event Status Changes'],
]

async function loadEvents(unified, signal) {
  if (!unified) {
    const { data } = await api.get('/admin/events', { params: { per_page: 50 }, signal })
    return data.data || []
  }
  const events = []
  for (let page = 1; ; page++) {
    const { data } = await api.get('/admin/events', { params: { summary: 1, per_page: 50, page }, signal })
    events.push(...data.data)
    if (page >= data.last_page) return events
  }
}

function loadAdminData(unified, signal) {
  return Promise.all([
    api.get('/admin/events/pending', { signal }),
    loadEvents(unified, signal),
    api.get('/categories', { signal }),
    api.get('/admin/venue-bookings', { signal }),
  ])
}

export function AdminEventPage() {
  const { notify } = useUi()
  return <AdminPage notify={notify} unified />
}

export default function AdminPage({ notify, unified = false }) {
  const [legacyTab, setLegacyTab] = useState('pending')
  const [params, setParams] = useSearchParams()
  const requestedTab = params.get('tab')
  const tab = unified ? (eventSections.some(([value]) => value === requestedTab) ? requestedTab : 'events') : legacyTab
  const setTab = (value) => {
    if (unified) setParams({ tab: value }, { replace: true })
    else setLegacyTab(value)
  }
  const reviewEventId = unified ? Number(params.get('resourceReview')) : 0
  const [suspendingEvent, setSuspendingEvent] = useState(null)
  const eventActions = useRef(null)
  const [initialLoading, setInitialLoading] = useState(true)
  const [pendingEvents, setPendingEvents] = useState([])
  const [allEvents, setAllEvents] = useState([])
  const [venueBookings, setVenueBookings] = useState([])
  const [categories, setCategories] = useState([])
  const [detailEvent, setDetailEvent] = useState(null)

  const [allocInputs, setAllocInputs] = useState({})
  const [catForm, setCatForm] = useState({ id: null, name: '', description: '' })

  const applyAdminData = (pRes, evs, cRes, vbRes) => {
    setPendingEvents(pRes.data.data || [])
    setAllEvents(evs)
    setCategories(cRes.data.data || [])
    setVenueBookings(vbRes.data.data || [])

    const initInputs = {}
    evs.forEach((ev) => {
      ;(ev.resource_allocations || []).forEach((a) => {
        initInputs[a.id] = {
          quantity_approved: a.quantity_approved ?? a.quantity_requested,
          quantity_returned: a.quantity_returned ?? (a.quantity_approved ?? a.quantity_requested),
          quantity_missing: a.quantity_missing ?? 0,
        }
      })
    })
    setAllocInputs(initInputs)
  }

  const loadAll = useCallback(async () => {
    try {
      applyAdminData(...await loadAdminData(unified))
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load admin data.'), 'error')
    }
  }, [notify, unified])

  useEffect(() => {
    const controller = new AbortController()
    loadAdminData(unified, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) applyAdminData(...data)
      })
      .catch((err) => {
        if (!controller.signal.aborted) notify(getErrorMessage(err, 'Failed to load admin data.'), 'error')
      })
      .finally(() => {
        if (!controller.signal.aborted) setInitialLoading(false)
      })
    return () => controller.abort()
  }, [notify, unified])

  useEffect(() => {
    if (tab === 'events' && reviewEventId > 0 && !initialLoading) {
      eventActions.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [tab, reviewEventId, initialLoading])

  const reviewEvent = async (eventId, decision) => {
    let remarks = null
    if (decision !== 'approved') {
      remarks = window.prompt(`Enter remarks for ${decision.replace('_', ' ')}:`)
      if (!remarks) return
    }
    try {
      await api.patch(`/admin/events/${eventId}/review`, { decision, remarks })
      notify(`Event ${decision.replace('_', ' ')}.`)
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to review event.'), 'error')
    }
  }

  const suspendEvent = async (eventId) => {
    const reason = window.prompt('Enter suspension reason (min 5 characters):')
    if (!reason) return
    try {
      await api.patch(`/admin/events/${eventId}/suspend`, { suspension_reason: reason })
      notify('Event suspended and booked venues released.')
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to suspend event.'), 'error')
    }
  }

  const reviewVenueBooking = async (bookingId, decision) => {
    try {
      await api.patch(`/admin/venue-bookings/${bookingId}/review`, { decision })
      notify(`Venue booking ${decision}.`)
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to review venue booking.'), 'error')
    }
  }

  const approveAllResources = async (eventId) => {
    try {
      await api.patch(`/admin/events/${eventId}/resources/review`, { approve_all: true })
      notify('All pending resources approved.')
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to approve all resources.'), 'error')
    }
  }

  const reviewAllocation = async (alloc, status) => {
    const vals = allocInputs[alloc.id] || {}
    const payload = { status }
    if (status === 'approved') payload.quantity_approved = Number(vals.quantity_approved)
    if (status === 'returned') {
      const appr = alloc.quantity_approved ?? alloc.quantity_requested
      const ret = Number(vals.quantity_returned ?? appr)
      payload.quantity_returned = ret
      payload.quantity_missing = Math.max(0, appr - ret)
    }
    if (status === 'missing' && Number(vals.quantity_missing) > 0) {
      payload.quantity_missing = Number(vals.quantity_missing)
    }

    try {
      await api.patch(`/admin/resource-allocations/${alloc.id}/review`, payload)
      notify(`Allocation updated (${status}).`)
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to review allocation.'), 'error')
    }
  }

  const saveCategory = async (e) => {
    e.preventDefault()
    try {
      const payload = { name: catForm.name, description: catForm.description || null }
      if (catForm.id) {
        await api.put(`/admin/categories/${catForm.id}`, payload)
        notify('Category updated.')
      } else {
        await api.post('/admin/categories', payload)
        notify('Category created.')
      }
      setCatForm({ id: null, name: '', description: '' })
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to save category.'), 'error')
    }
  }

  const deleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return
    try {
      await api.delete(`/admin/categories/${id}`)
      notify('Category deleted.')
      loadAll()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to delete category.'), 'error')
    }
  }

  return (
    <div className={unified ? 'venue-module admin-event-page' : undefined}>
      {unified ? <>
        <PageHeader title="Event" subtitle="Manage event categories, review proposals, and oversee event bookings and attendance." />
        <nav className="venue-tabs admin-event-tabs" aria-label="Event Sections">
          {eventSections.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{label}</button>
          ))}
        </nav>
        {initialLoading && <p className="list-message" role="status">Loading event data…</p>}
        {tab === 'events' && !initialLoading && <AdminEventDirectory events={allEvents}
          onSuspend={setSuspendingEvent} />}
        {suspendingEvent && <ReviewDialog title="Suspend Event" name={suspendingEvent.title || 'Untitled Event'}
          remarksRequired minRemarksLength={5} onClose={() => setSuspendingEvent(null)} submit={async (reason) => {
            await api.patch(`/admin/events/${suspendingEvent.id}/suspend`, { suspension_reason: reason })
            notify('Event suspended and booked venues released.')
            await loadAll()
          }} />}
        {tab === 'categories' && !initialLoading && <AdminEventCategories categories={categories} onChanged={loadAll} />}
        {tab === 'pending' && !initialLoading && <AdminEventProposals proposals={pendingEvents} onChanged={loadAll} />}
        {tab === 'venues' && !initialLoading && <AdminEventVenueBookings bookings={venueBookings} onChanged={loadAll} />}
        {tab === 'status-changes' && <AdminEventStatusChanges />}
      </> : <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Console</h1>
          <p className="page-subtitle">Approve event proposals, review resource allocations, and review venue bookings.</p>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab-btn ${tab === 'pending' ? 'active' : ''}`} onClick={() => setTab('pending')}>
          Pending Proposals ({pendingEvents.length})
        </button>
        <button className={`tab-btn ${tab === 'events' ? 'active' : ''}`} onClick={() => setTab('events')}>
          All Events &amp; Resource Review ({allEvents.length})
        </button>
        <button className={`tab-btn ${tab === 'venues' ? 'active' : ''}`} onClick={() => setTab('venues')}>
          Venue Bookings ({venueBookings.length})
        </button>
        <button className={`tab-btn ${tab === 'categories' ? 'active' : ''}`} onClick={() => setTab('categories')}>
          Categories ({categories.length})
        </button>
      </div>

      </>}

      <div className={unified ? 'event-planning admin-event-content' : undefined}>
      {!unified && tab === 'pending' && !initialLoading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {pendingEvents.length === 0 ? (
            <div className="card empty-state">No pending event proposals.</div>
          ) : (
            pendingEvents.map((ev) => (
              <div key={ev.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <div className="actions-row" style={{ marginBottom: '0.25rem' }}>
                    <StatusBadge status={ev.status} />
                    <span className="badge badge-indigo">{ev.category?.name}</span>
                  </div>
                  <h3 style={{ margin: 0 }}>{ev.title}</h3>
                  <div className="muted">
                    Organizer: {ev.organizer?.full_name} ({ev.organizer?.faculty})
                  </div>
                </div>
                <div className="actions-row">
                  <button className="btn btn-secondary btn-sm" onClick={() => setDetailEvent(ev)}>
                    Details
                  </button>
                  <button className="btn btn-success btn-sm" onClick={() => reviewEvent(ev.id, 'approved')}>
                    Approve
                  </button>
                  <button className="btn btn-warning btn-sm" onClick={() => reviewEvent(ev.id, 'revision_requested')}>
                    Request Revision
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => reviewEvent(ev.id, 'rejected')}>
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'events' && (!unified || reviewEventId > 0) && (
        <div ref={eventActions} aria-label="Event Resource Review" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {allEvents.filter((event) => !unified || event.id === reviewEventId).map((ev) => {
            const allocs = ev.resource_allocations || []
            const hasPendingAllocs = allocs.some((a) => a.status === 'pending')

            return (
              <div key={ev.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div className="actions-row">
                      <StatusBadge status={ev.status} />
                      <strong>{ev.title}</strong>
                    </div>
                    <div className="muted">Organizer: {ev.organizer?.full_name}</div>
                  </div>
                  <div className="actions-row">
                    {unified ? <Link className="venue-overview-link" to={`/admin/events/${ev.id}`}>View Details</Link> : (
                      <button className="btn btn-secondary btn-sm" onClick={() => setDetailEvent(ev)}>Details</button>
                    )}
                    {!unified && ['approved', 'published'].includes(ev.status) && (
                      <button className="btn btn-danger btn-sm" onClick={() => suspendEvent(ev.id)}>
                        Suspend
                      </button>
                    )}
                    {hasPendingAllocs && (
                      <button className="btn btn-success btn-sm" onClick={() => approveAllResources(ev.id)}>
                        Approve All Pending Resources
                      </button>
                    )}
                  </div>
                </div>

                {allocs.length > 0 && (
                  <div className="table-wrap" style={{ marginTop: '0.85rem' }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Resource</th>
                          <th>Window</th>
                          <th>Status</th>
                          <th>Req / Appr</th>
                          <th>Ret / Miss</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allocs.map((a) => {
                          const vals = allocInputs[a.id] || {}
                          const appr = a.quantity_approved ?? a.quantity_requested
                          return (
                            <tr key={a.id}>
                              <td>{a.resource?.name}</td>
                              <td className="muted">
                                {formatDateTime(a.start_datetime)} → {formatDateTime(a.end_datetime)}
                              </td>
                              <td>
                                <StatusBadge status={a.status} />
                              </td>
                              <td>
                                {a.status === 'pending' ? (
                                  <div className="actions-row">
                                    <span>{a.quantity_requested} /</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max={a.quantity_requested}
                                      style={{ width: 64 }}
                                      value={vals.quantity_approved ?? a.quantity_requested}
                                      onChange={(e) =>
                                        setAllocInputs((p) => ({
                                          ...p,
                                          [a.id]: { ...p[a.id], quantity_approved: e.target.value },
                                        }))
                                      }
                                    />
                                  </div>
                                ) : (
                                  `${a.quantity_requested} / ${a.quantity_approved ?? '—'}`
                                )}
                              </td>
                              <td>
                                {a.status === 'returned_pending' ? (
                                  <div>
                                    <div className="actions-row">
                                      <input
                                        type="number"
                                        min="0"
                                        max={appr}
                                        style={{ width: 64 }}
                                        value={vals.quantity_returned ?? appr}
                                        onChange={(e) => {
                                          const ret = Math.max(0, Math.min(appr, Number(e.target.value) || 0))
                                          setAllocInputs((p) => ({
                                            ...p,
                                            [a.id]: { ...p[a.id], quantity_returned: ret, quantity_missing: appr - ret },
                                          }))
                                        }}
                                      />
                                      <span className="muted">/ {appr}</span>
                                    </div>
                                    <div className="muted" style={{ fontSize: '0.75rem' }}>
                                      Missing: {Math.max(0, appr - (vals.quantity_returned ?? appr))}
                                    </div>
                                  </div>
                                ) : (
                                  `${a.quantity_returned ?? 0} / ${a.quantity_missing ?? 0}`
                                )}
                              </td>
                              <td>
                                <div className="actions-row">
                                  {a.status === 'pending' && (
                                    <>
                                      <button className="btn btn-success btn-sm" onClick={() => reviewAllocation(a, 'approved')}>
                                        Approve
                                      </button>
                                      <button className="btn btn-danger btn-sm" onClick={() => reviewAllocation(a, 'rejected')}>
                                        Reject
                                      </button>
                                    </>
                                  )}
                                  {a.status === 'approved' && (
                                    <button className="btn btn-primary btn-sm" onClick={() => reviewAllocation(a, 'collected')}>
                                      Mark Collected
                                    </button>
                                  )}
                                  {a.status === 'collected' && (
                                    <>
                                      <button className="btn btn-success btn-sm" onClick={() => reviewAllocation(a, 'returned')}>
                                        Confirm Return
                                      </button>
                                      <button className="btn btn-danger btn-sm" onClick={() => reviewAllocation(a, 'missing')}>
                                        Confirm Missing
                                      </button>
                                    </>
                                  )}
                                  {a.status === 'returned_pending' && (
                                    <>
                                      <button className="btn btn-success btn-sm" onClick={() => reviewAllocation(a, 'returned')}>
                                        Confirm Return
                                      </button>
                                      <button className="btn btn-danger btn-sm" onClick={() => reviewAllocation(a, 'missing')}>
                                        Confirm Missing
                                      </button>
                                    </>
                                  )}
                                  {a.status === 'missing_pending' && (
                                    <>
                                      <button className="btn btn-danger btn-sm" onClick={() => reviewAllocation(a, 'missing')}>
                                        Confirm Missing
                                      </button>
                                      <button className="btn btn-success btn-sm" onClick={() => reviewAllocation(a, 'returned')}>
                                        Confirm Return
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {!unified && tab === 'venues' && !initialLoading && (
        <div className="card table-wrap">
          {venueBookings.length === 0 ? (
            <div className="empty-state">No venue bookings found.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Venue</th>
                  <th>Window</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {venueBookings.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.event?.title || `Event #${b.event_id}`}</strong>
                      <div className="muted">{b.event?.organizer?.full_name}</div>
                    </td>
                    <td>{b.venue?.venue_name || `Venue #${b.venue_id}`}</td>
                    <td className="muted">
                      {formatDateTime(b.start_datetime)} → {formatDateTime(b.end_datetime)}
                    </td>
                    <td>
                      <StatusBadge status={b.status} />
                    </td>
                    <td>
                      {b.status === 'pending' && (
                        <div className="actions-row">
                          <button className="btn btn-success btn-sm" onClick={() => reviewVenueBooking(b.id, 'approved')}>
                            Approve
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => reviewVenueBooking(b.id, 'rejected')}>
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {!unified && tab === 'categories' && !initialLoading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <form className="card form-row" style={{ alignItems: 'flex-end' }} onSubmit={saveCategory}>
            <div className="form-group">
              <label>Category Name *</label>
              <input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required />
            </div>
            <div className="form-group">
              <label>Description</label>
              <input value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
            </div>
            <div className="actions-row">
              <button type="submit" className="btn btn-primary">
                {catForm.id ? 'Update' : 'Add Category'}
              </button>
              {catForm.id && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCatForm({ id: null, name: '', description: '' })}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Events</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>{c.description || '—'}</td>
                    <td>{c.events_count ?? 0}</td>
                    <td>
                      <div className="actions-row">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setCatForm({ id: c.id, name: c.name, description: c.description || '' })}
                        >
                          Edit
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => deleteCategory(c.id)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {detailEvent && <EventDetailModal event={detailEvent} onClose={() => setDetailEvent(null)} />}
      </div>
    </div>
  )
}
