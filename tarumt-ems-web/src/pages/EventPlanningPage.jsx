/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useMemo, useState } from 'react'
import { Dropdown } from 'react-bootstrap'
import api, { getErrorMessage } from '../api/client'
import EventFormModal from '../components/EventFormModal'
import EventImagesModal from '../components/EventImagesModal'
import SeriesManageModal from '../components/SeriesManageModal'
import ResourceBookingModal from '../components/ResourceBookingModal'
import VenueBookingModal from '../components/VenueBookingModal'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import EventCover from '../components/EventCover'
import PageHeader from '../components/PageHeader'
import VenuePagination from '../components/VenuePagination'
import { eventStatusNotice } from '../lib/eventStatusNotice'
import { useAuth } from '../context/useAuth'
import { useUi } from '../context/useUi'
import { ReviewDialog } from '../components/AdminEventSections'
import { formatDateTime } from '../lib/format'
import '../styles/venue.css'
import '../styles/organizer-events.css'

// The backend only completes an event once every session's teardown (or end) time has passed.
function hasEnded(event) {
  const ends = (event.schedules || []).map((s) => new Date(s.teardown_end_datetime || s.end_datetime).getTime())
  const last = Math.max(0, ...ends.filter((t) => !Number.isNaN(t)))
  return last > 0 && last <= Date.now()
}

// Latest session start of an event, used to order events and series.
function latestStart(event) {
  const starts = (event.schedules || []).map((s) => new Date(s.start_datetime).getTime()).filter((t) => !Number.isNaN(t))
  return starts.length ? Math.max(...starts) : 0
}

// Group the matching events by series. Standalone events form their own group.
// Editions inside a series run newest first; series run newest first by their latest edition.
function buildGroups(events) {
  const byKey = new Map()
  for (const event of events) {
    const key = event.series_id ? `series-${event.series_id}` : `event-${event.id}`
    if (!byKey.has(key)) byKey.set(key, { key, seriesId: event.series_id ?? null, series: event.series ?? null, events: [] })
    byKey.get(key).events.push(event)
  }
  const groups = [...byKey.values()]
  for (const group of groups) {
    group.events.sort((a, b) => latestStart(b) - latestStart(a) || b.id - a.id)
    group.latest = Math.max(...group.events.map(latestStart))
  }
  return groups.sort((a, b) => b.latest - a.latest)
}

export default function EventPlanningPage({ notify }) {
  const { confirm } = useUi()
  const { user } = useAuth()
  const { search: filterQuery } = useLocation()
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [seriesList, setSeriesList] = useState([])
  const [filters, setFilters] = useSearchParams()
  const statusFilter = filters.get('status') ?? ''
  const search = filters.get('q') ?? ''
  const phase = filters.get('phase') ?? ''
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [refresh, setRefresh] = useState(0)
  const [openSeries, setOpenSeries] = useState(() => new Set())
  const [managingSeriesId, setManagingSeriesId] = useState(null)

  function updateFilters(values) {
    setFilters(Object.fromEntries(Object.entries(values).filter(([, value]) => value)), { replace: true })
    setPage(1)
  }
  const [loading, setLoading] = useState(true)

  const [cancelling, setCancelling] = useState(null)
  const [acting, setActing] = useState(false)
  const [formModal, setFormModal] = useState(null) // null | { event?: obj }
  const [resourceEvent, setResourceEvent] = useState(null)
  const [imagesEvent, setImagesEvent] = useState(null)
  const [venueEvent, setVenueEvent] = useState(null)

  const fetchMyEvents = () => setRefresh((value) => value + 1)

  // Load every matching event at once so series can be grouped; the status filter
  // is applied by the server, so a series only shows editions with that status.
  useEffect(() => {
    const controller = new AbortController()
    const params = { per_page: 500, status: statusFilter, search: search.trim(), phase }
    api
      .get('/my-events', { params, signal: controller.signal })
      .then(({ data }) => setEvents(data.data || []))
      .catch((err) => {
        if (!controller.signal.aborted) notify(getErrorMessage(err, 'Failed to load your events.'), 'error')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [notify, phase, refresh, search, statusFilter])

  const loadSeries = () => api.get('/series').then(({ data }) => setSeriesList(data.data || [])).catch(() => {})

  useEffect(() => {
    api.get('/categories').then(({ data }) => setCategories(data.data || [])).catch(() => {})
    loadSeries()
  }, [])

  const groups = useMemo(() => buildGroups(events), [events])
  const lastPage = Math.max(1, Math.ceil(groups.length / pageSize))
  const currentPage = Math.min(page, lastPage)
  const firstRecord = (currentPage - 1) * pageSize
  const visibleGroups = groups.slice(firstRecord, firstRecord + pageSize)

  const managingSeries = managingSeriesId ? seriesList.find((item) => item.id === managingSeriesId) : null

  function toggleSeries(key) {
    setOpenSeries((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function runAction(event, action, label, message) {
    const deleting = action === 'delete'
    if (acting || !await confirm({
      title: label,
      message,
      confirmLabel: label,
      danger: deleting,
    })) return

    setActing(true)
    try {
      const url = '/events/' + event.id
      if (deleting) await api.delete(url)
      else await api.patch(url + '/' + action)
      notify(deleting ? 'Draft deleted.' : 'Event status updated.')
      fetchMyEvents()
    } catch (err) {
      notify(getErrorMessage(err, 'Could not update the event.'), 'error')
    } finally {
      setActing(false)
    }
  }

  function renderEventCard(event) {
    const notice = eventStatusNotice(event)
    const session = event.schedules?.[0]
    const status = event.status
    const editable = ['draft', 'revision_requested'].includes(status)
    const running = ['approved', 'published'].includes(status)
    const ended = hasEnded(event)
    const ticketed = event.requires_registration !== false
    const name = event.title || 'Untitled Draft'
    const registrationUrl = '/events/' + event.id
    const tools = [
      status !== 'cancelled' && {
        icon: 'images', label: 'Images', count: (event.banner_images?.length ?? 0) + (event.gallery_images?.length ?? 0),
        onClick: () => setImagesEvent(event),
      },
      running && event.requires_venue !== false && {
        icon: 'geo-alt', label: 'Venue', count: event.venue_bookings?.length ?? 0, onClick: () => setVenueEvent(event),
      },
      (running || status === 'suspended') && {
        icon: 'boxes', label: 'Resources', count: event.resource_allocations?.length ?? 0, onClick: () => setResourceEvent(event),
      },
      (running || status === 'completed') && {
        icon: 'person-badge', label: 'Staff',
        count: event.pending_staff_count > 0 ? event.pending_staff_count + ' Pending' : event.staff?.length ?? 0,
        to: registrationUrl + '/participants?tab=staff',
      },
      ticketed && { icon: 'people', label: 'Participants', to: registrationUrl + '/participants' },
    ].filter(Boolean)
    const transitions = [
      editable && { icon: 'pencil', label: 'Edit Event', onClick: () => setFormModal({ event }) },
      editable && {
        icon: 'send', label: 'Submit for Approval',
        onClick: () => runAction(event, 'submit', 'Submit for Approval', 'Send this event to the administrator for approval?'),
      },
      status === 'pending_approval' && {
        icon: 'arrow-return-left', label: 'Withdraw to Draft',
        onClick: () => runAction(event, 'unsubmit', 'Withdraw to Draft', 'Withdraw this proposal from admin review and return it to Draft?'),
      },
      status === 'approved' && {
        icon: 'broadcast', label: 'Publish Event',
        onClick: () => runAction(event, 'publish', 'Publish Event', 'Publish this event so it can appear in the campus events directory?'),
      },
      // Only a published event can be completed. An approved event was never published, so it can only be cancelled.
      status === 'published' && ended && {
        icon: 'check-circle', label: 'Complete Event',
        onClick: () => runAction(event, 'complete', 'Complete Event', 'Mark this event as Completed? Any required bookings and resource returns must already be complete.'),
      },
      status === 'draft' && { icon: 'trash', label: 'Delete Draft', danger: true, onClick: () => runAction(event, 'delete', 'Delete Draft', 'Permanently delete this draft event?') },
      // Backend allows cancel from approved, published and revision_requested only.
      // A proposal under review must be withdrawn to Draft first.
      (running || status === 'revision_requested') && {
        icon: 'x-circle', label: 'Cancel Event', danger: true, onClick: () => setCancelling(event),
      },
    ].filter(Boolean)

    return (
      <article key={event.id} className="organizer-event-card">
        <EventCover event={event} variant="thumb" />
        <div className="organizer-event-content">
          <div className="organizer-event-meta">
            <span className="organizer-event-status" data-status={status}>
              {status.replaceAll('_', ' ')}
            </span>
            {[event.category?.name, event.edition_label].filter(Boolean).join(' · ')}
          </div>
          <h2>{name}</h2>
          <p className="organizer-event-date">
            <i className="bi bi-calendar3" aria-hidden="true" />
            {session?.start_datetime ? formatDateTime(session.start_datetime) : 'No date set'}
            {event.schedules?.length > 1 && ' · ' + event.schedules.length + ' sessions'}
          </p>
          {notice && <p className="organizer-event-notice">
            <i className="bi bi-info-circle" aria-hidden="true" />{notice.title}
          </p>}
          {ticketed && <dl className="organizer-event-stats">
            <div><dt>Registered</dt><dd>{event.registered_count}{event.max_capacity > 0 && <small> / {event.max_capacity}</small>}</dd></div>
            <div><dt>Waitlisted</dt><dd>{event.waitlisted_count}</dd></div>
            <div><dt>Checked In</dt><dd>{event.checked_in_count}</dd></div>
            <div><dt>Cancelled</dt><dd>{event.cancelled_count}</dd></div>
          </dl>}
        </div>
        <div className="organizer-event-actions">
          <Link className="venue-view-link" to={'/organizer/events/' + event.id + filterQuery}
            title={notice ? 'View Status Details' : 'View Details'} aria-label={'View details for ' + name}>
            <i className="bi bi-eye" aria-hidden="true" />
          </Link>
          {tools.length + transitions.length > 0 && (
            <Dropdown align="end">
              <Dropdown.Toggle id={'organizer-event-actions-' + event.id} variant="secondary" size="sm" aria-label={'More actions for ' + name}>
                <i className="bi bi-three-dots" aria-hidden="true" />
              </Dropdown.Toggle>
              <Dropdown.Menu>
                {[...tools, ...transitions].map(({ icon, label, count, danger, to, onClick }) => (
                  <Dropdown.Item key={label} as={to ? Link : 'button'} to={to} onClick={onClick} className={danger ? 'text-danger' : undefined}>
                    <i className={'bi bi-' + icon} aria-hidden="true" />
                    {label}{count !== undefined && <small>{count}</small>}
                  </Dropdown.Item>
                ))}
              </Dropdown.Menu>
            </Dropdown>
          )}
        </div>
      </article>
    )
  }

  function renderSeriesGroup(group) {
    const open = openSeries.has(group.key)
    const latest = group.events[0]
    const seriesInfo = seriesList.find((item) => item.id === group.seriesId) ?? group.series
    const name = seriesInfo?.name ?? 'Series'
    const canManage = seriesInfo && seriesInfo.owner_id === user?.id
    const count = group.events.length
    return (
      <section key={group.key} className="organizer-series-group" aria-label={name}>
        <div className="organizer-series-group-header">
          <button type="button" className="subtle organizer-series-toggle" aria-expanded={open}
            onClick={() => toggleSeries(group.key)}>
            <i className={'bi bi-chevron-' + (open ? 'down' : 'right')} aria-hidden="true" />
            <span className="fw-semibold">{name}</span>
          </button>
          <small className="muted">
            {count} {count === 1 ? 'edition' : 'editions'} · latest: {latest.edition_label || latest.title || 'Untitled'} ({latest.status.replaceAll('_', ' ')})
          </small>
          {canManage && (
            <button type="button" className="subtle" onClick={() => setManagingSeriesId(seriesInfo.id)}>
              <i className="bi bi-people me-1" aria-hidden="true" />Manage series
            </button>
          )}
        </div>
        {open && <div className="organizer-series-group-body">{group.events.map(renderEventCard)}</div>}
      </section>
    )
  }

  return (
    <div className="organizer-events-page venue-module">
      <PageHeader title="My Events" subtitle="Plan your events and manage venues, resources, registrations and attendance."
        actions={<div className="admin-resource-form-actions">
          <Link className="venue-overview-link organizer-planning-link" to="/organizer/planning/calendar"><i className="bi bi-calendar3" aria-hidden="true" /><span>Calendar</span></Link>
          <Link className="venue-overview-link organizer-planning-link" to="/organizer/planning/series"><i className="bi bi-collection" aria-hidden="true" /><span>Series</span></Link>
          <button type="button" className="primary" onClick={() => setFormModal({ event: null })}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Propose Event
          </button>
        </div>} />

      <section className="directory venue-filter-panel" aria-label="Event Filters">
        <div className="fields filters organizer-event-filters">
          <label>Event Name<input type="search" value={search} onChange={(e) => updateFilters({ q: e.target.value, status: statusFilter, phase })} /></label>
          <label>Event Phase<select value={phase} onChange={(e) => updateFilters({ q: search, status: statusFilter, phase: e.target.value })}>
            <option value="">All Phases</option>
            <option value="upcoming">Upcoming</option>
            <option value="live">Happening Now</option>
            <option value="past">Past</option>
          </select></label>
          <label>Status<select value={statusFilter} onChange={(e) => updateFilters({ q: search, status: e.target.value, phase })}>
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="revision_requested">Revision Requested</option>
            <option value="approved">Approved</option>
            <option value="published">Published</option>
            <option value="completed">Completed</option>
            <option value="suspended">Suspended</option>
            <option value="cancelled">Cancelled</option>
          </select></label>
          <button type="button" className="subtle" onClick={() => updateFilters({})}>Clear Filters</button>
        </div>
      </section>

      {loading ? (
        <div className="card empty-state">Loading your events...</div>
      ) : groups.length === 0 ? (
        <div className="card empty-state">No events match these filters.</div>
      ) : (
        <div className="organizer-event-list">
          {visibleGroups.map((group) => (group.seriesId ? renderSeriesGroup(group) : renderEventCard(group.events[0])))}
        </div>
      )}

      {groups.length > 0 && <div className="venue-module organizer-event-pagination"><VenuePagination label="My Events Pagination" page={currentPage}
        lastPage={lastPage} pageSize={pageSize} firstRecord={firstRecord}
        visibleCount={visibleGroups.length} total={groups.length}
        onSizeChange={(size) => { setPageSize(size); setPage(1) }} onPageChange={setPage} /></div>}

      {cancelling && <ReviewDialog title="Cancel Event" name={cancelling.title || 'Untitled Draft'}
        remarksRequired minRemarksLength={10} maxRemarksLength={500} onClose={() => setCancelling(null)}
        submit={async (cancellation_reason) => {
          await api.patch('/events/' + cancelling.id + '/cancel', { cancellation_reason })
          notify('Event cancelled.')
          fetchMyEvents()
        }} />}

      {formModal && (
        <EventFormModal
          event={formModal.event}
          categories={categories}
          seriesList={seriesList}
          notify={notify}
          onClose={() => setFormModal(null)}
          onSaved={() => {
            setFormModal(null)
            loadSeries()
            fetchMyEvents()
          }}
        />
      )}

      {managingSeries && (
        <SeriesManageModal
          series={managingSeries}
          notify={notify}
          onClose={() => setManagingSeriesId(null)}
          onChanged={async () => {
            await loadSeries()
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
