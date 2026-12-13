/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 * Purpose:  Upcoming events list and calendar view with filters.
 */

import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Form, ProgressBar } from 'react-bootstrap'
import { Link, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import AppliedFilters from '../components/AppliedFilters'
import EmptyState from '../components/EmptyState'
import EventCalendar from '../components/EventCalendar'
import EventCover from '../components/EventCover'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import { roleOf } from '../lib/roles'
import { dateParts, formatDateTime } from '../lib/format'
import '../styles/events-list.css'

/** What the attendee can do right now, in their words. */
const STATE_COPY = {
  open: null,
  waitlist: 'Full — waiting list open',
  closed: 'Registration closed',
  not_needed: 'Open to all — just turn up',
  started: 'Already started',
  ended: 'Ended',
  cancelled: 'Cancelled',
}

const AVAILABILITY = {
  open: 'Seats available',
  waitlist: 'Waiting list open',
  mine: "I'm registered",
}
const WHEN = { week: 'Next 7 days', month: 'Next 30 days', past: 'Past events' }
const SORT = { soonest: 'Soonest first', seats: 'Most seats left', title: 'A–Z' }

export default function EventsListPage() {
  const { user } = useAuth()
  return <PublicEventsList user={user} />
}

function PublicEventsList({ user }) {
  const [allEvents, setEvents] = useState([])
  const organizer = roleOf(user) === 'organizer'
  const userId = user?.id
  const events = useMemo(() => organizer
    ? allEvents.filter((event) => event.organizer_id !== userId && ['open', 'waitlist'].includes(event.registration_state))
    : allEvents, [allEvents, organizer, userId])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Filters live in the URL, so a filtered list survives a refresh and can
  // be shared ("all workshops with seats this week").
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const availability = params.get('availability') ?? ''
  const when = organizer && params.get('when') === 'past' ? '' : (params.get('when') ?? '')
  const sort = params.get('sort') ?? 'soonest'
  // Layout preference: remembered on this device, grid by default.
  const [view, setView] = useState(() => localStorage.getItem('events-view') ?? 'grid')
  // On a phone the four dropdowns fold behind one button (module4.css).
  const [filtersOpen, setFiltersOpen] = useState(false)
  // Filters set away from their default, shown on the folded button.
  const activeFilters = [category, availability, when, sort !== 'soonest' && sort].filter(Boolean).length
  function chooseView(next) {
    setView(next)
    localStorage.setItem('events-view', next)
  }

  function setParam(key, value) {
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true })
  }

  useEffect(() => {
    client
      .get('/api/registration/events')
      .then((res) => setEvents(res.data))
      .catch(() => setError("Events couldn't be loaded. Check your connection and refresh the page."))
      .finally(() => setLoading(false))
  }, [])

  const categories = useMemo(
    () => [...new Map(events.filter((e) => e.category).map((e) => [e.category.id, e.category])).values()],
    [events],
  )

  const needle = query.trim().toLowerCase()
  const horizon = when === 'week' ? 7 : when === 'month' ? 30 : null
  // Evaluated once per render on purpose: "the next 7 days" from now.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now()

  const visible = events
    .filter((e) => !category || String(e.category?.id) === category)
    .filter((e) => !needle || e.title.toLowerCase().includes(needle) || e.description?.toLowerCase().includes(needle) || e.category?.name.toLowerCase().includes(needle))
    .filter((e) => {
      if (availability === 'open') return e.registration_state === 'open'
      if (availability === 'waitlist') return e.registration_state === 'waitlist'
      if (availability === 'mine') return !!e.my_status
      return true
    })
    // An "upcoming" list shows what you can still go to: finished events
    // only appear when you ask for past events.
    .filter((e) => (when === 'past' ? e.registration_state === 'ended' : e.registration_state !== 'ended'))
    .filter((e) => {
      if (!horizon) return true
      if (!e.next_session_at) return false
      const t = new Date(e.next_session_at).getTime()
      return t >= now - 86400000 && t <= now + horizon * 86400000
    })
    .sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title)
      if (sort === 'seats') return (b.seats_left ?? Infinity) - (a.seats_left ?? Infinity)
      return (a.next_session_at ? new Date(a.next_session_at) : Infinity) - (b.next_session_at ? new Date(b.next_session_at) : Infinity)
    })

  const chips = [
    needle && { key: 'q', label: `“${query.trim()}”`, onRemove: () => setParam('q', '') },
    category && { key: 'category', label: categories.find((c) => String(c.id) === category)?.name ?? 'Category', onRemove: () => setParam('category', '') },
    availability && { key: 'availability', label: AVAILABILITY[availability], onRemove: () => setParam('availability', '') },
    when && { key: 'when', label: WHEN[when], onRemove: () => setParam('when', '') },
  ].filter(Boolean)

  function clearAll() {
    setParams(sort !== 'soonest' ? { sort } : {}, { replace: true })
  }

  if (loading) return <PageLoading />

  return (
    <div className={organizer ? 'upcoming-events venue-module organizer-registration-events' : 'upcoming-events'}>
      <PageHeader
        title={organizer ? 'Events' : when === 'past' ? 'Past Events' : 'Upcoming Events'}
        subtitle="Browse campus events and find a session to join."
      />

      {error && <Alert variant="danger">{error}</Alert>}

      {events.length > 0 && (
        <>
          <div className={organizer ? 'directory venue-filter-panel fields filters organizer-registration-filters' : 'filter-bar filters-collapsible' + (filtersOpen ? ' is-open' : '')} role="search">
            <Form.Group controlId="eventSearch" className="filter-search">
              <Form.Label>{organizer ? 'Event Name' : 'Search'}</Form.Label>
              <Form.Control type="search" placeholder="Event name, topic or category" value={query} onChange={(e) => setParam('q', e.target.value)} />
            </Form.Group>
            {!organizer && <Button
              variant="outline-light"
              className="filter-toggle"
              aria-expanded={filtersOpen}
              aria-controls="eventCategory eventAvailability eventWhen eventSort"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <i className="bi bi-sliders me-1" aria-hidden="true" />
              Filters{activeFilters > 0 && ` (${activeFilters})`}
            </Button>}
            {categories.length > 1 && (
              <Form.Group controlId="eventCategory" className="filter-select">
                <Form.Label>Category</Form.Label>
                <Form.Select value={category} onChange={(e) => setParam('category', e.target.value)}>
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({events.filter((e) => e.category?.id === c.id).length})
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            )}
            <Form.Group controlId="eventAvailability" className="filter-select">
              <Form.Label>Availability</Form.Label>
              <Form.Select value={availability} onChange={(e) => setParam('availability', e.target.value)}>
                <option value="">Any</option>
                <option value="open">{AVAILABILITY.open} ({events.filter((e) => e.registration_state === 'open').length})</option>
                <option value="waitlist">{AVAILABILITY.waitlist} ({events.filter((e) => e.registration_state === 'waitlist').length})</option>
                {user && <option value="mine">{AVAILABILITY.mine} ({events.filter((e) => e.my_status).length})</option>}
              </Form.Select>
            </Form.Group>
            <Form.Group controlId="eventWhen" className="filter-select">
              <Form.Label>When</Form.Label>
              <Form.Select value={when} onChange={(e) => setParam('when', e.target.value)}>
                <option value="">Any time</option>
                <option value="week">{WHEN.week}</option>
                <option value="month">{WHEN.month}</option>
                {!organizer && <option value="past">{WHEN.past} ({events.filter((e) => e.registration_state === 'ended').length})</option>}
              </Form.Select>
            </Form.Group>
            <Form.Group controlId="eventSort" className="filter-select">
              <Form.Label>Sort by</Form.Label>
              <Form.Select value={sort} onChange={(e) => setParam('sort', e.target.value === 'soonest' ? '' : e.target.value)}>
                {Object.entries(SORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Form.Select>
            </Form.Group>
            {organizer && <button className="subtle" type="button" onClick={() => setParams({}, { replace: true })}>Clear Filters</button>}
          </div>
          <div className="upcoming-events-toolbar">
            <AppliedFilters chips={chips} onClearAll={clearAll} count={visible.length} total={events.length} noun="event" />
            <ViewToggle view={view} onChange={chooseView} />
          </div>
        </>
      )}

      {events.length === 0 && !error && <EmptyState>{organizer ? 'No events are open for registration right now.' : "Nothing's been published yet. Check back soon."}</EmptyState>}
      {events.length > 0 && visible.length === 0 && (
        <EmptyState action={<Button variant="outline-light" size="sm" onClick={clearAll}>Clear filters</Button>}>
          No events match these filters.
        </EmptyState>
      )}

      {visible.length > 0 && view === 'calendar' ? (
        <EventCalendar events={visible} allEvents={events} />
      ) : view === 'grid' ? (
        <div className="event-grid">
          {visible.map((event) => <EventCard key={event.id} event={event} user={user} />)}
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {visible.map((event) => <EventRow key={event.id} event={event} user={user} />)}
        </div>
      )}
    </div>
  )
}

const VIEWS = [
  { key: 'grid', label: 'Grid view', icon: 'bi-grid-3x2-gap' },
  { key: 'list', label: 'List view', icon: 'bi-list-ul' },
  { key: 'calendar', label: 'Calendar view', icon: 'bi-calendar3' },
]

/** Grid, list or calendar — icon buttons, each with a spoken and hover label. */
function ViewToggle({ view, onChange }) {
  return (
    <div className="view-toggle" role="group" aria-label="Layout">
      {VIEWS.map((v) => (
        <button key={v.key} type="button" aria-pressed={view === v.key} aria-label={v.label} title={v.label} onClick={() => onChange(v.key)}>
          <i className={`bi ${v.icon}`} aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

/** Seats filled, or the plain count when there's no limit. */
function SeatMeter({ event, compact = false }) {
  if (event.requires_registration === false) {
    return <p className="text-secondary small mb-0"><i className="bi bi-door-open me-1" aria-hidden="true" />No registration needed</p>
  }
  // No seat limit is null (Module 2) or 0 (older events).
  if (!event.max_capacity) {
    return <p className="text-secondary small mb-0">{event.registered_count} registered · no seat limit</p>
  }
  const pct = Math.min(100, ((event.max_capacity - (event.seats_left ?? 0)) / event.max_capacity) * 100)
  return (
    <>
      <ProgressBar now={pct} variant={event.seats_left === 0 ? 'danger' : undefined} className="mb-1" style={compact ? undefined : { maxWidth: 260 }} />
      <p className="text-secondary small mb-0">
        {event.seats_left > 0 ? `${event.seats_left} of ${event.max_capacity} seats left` : `All ${event.max_capacity} seats taken`}
        {event.waitlisted_count > 0 && ` · ${event.waitlisted_count} in the queue`}
      </p>
    </>
  )
}

/** What the visitor can do with this event right now — the same in both layouts. */
function EventAction({ event, user }) {
  const signedIn = !!user
  // Admins, and an organizer looking at their own event, manage it rather
  // than register for it.
  if (user && (roleOf(user) === 'admin' || event.organizer_id === user.id)) {
    return (
      <Button as={Link} to={`/events/${event.id}/participants`} variant="outline-light" className="w-100 event-action">
        <i className="bi bi-people me-1" /> {roleOf(user) === 'admin' ? 'View' : 'Manage'}
      </Button>
    )
  }
  if (event.my_status) {
    return (
      <div className="event-action">
        <StatusBadge status={event.my_status} position={event.my_waitlist_position} />
        <Link to={`/my/registrations/${event.my_registration_id}`} className="small">
          {event.my_status === 'waitlisted' ? 'Track my place' : 'View my ticket'}
        </Link>
      </div>
    )
  }
  if (!['open', 'waitlist'].includes(event.registration_state)) {
    return <span className="event-action text-secondary small">{STATE_COPY[event.registration_state]}</span>
  }
  return (
    <Button
      as={Link}
      to={signedIn ? `/events/${event.id}/register` : '/login'}
      state={signedIn ? undefined : { from: `/events/${event.id}/register` }}
      className="btn-brand w-100 event-action"
    >
      {event.registration_state === 'waitlist'
        ? <><i className="bi bi-hourglass-split me-1" /> Join waiting list</>
        : <><i className="bi bi-ticket-perforated me-1" /> Register</>}
    </Button>
  )
}

function EventBadges({ event }) {
  return (
    <div className="d-flex flex-wrap gap-2 mb-2">
      {event.category && <Badge className="event-category-badge" bg="">{event.category.name}</Badge>}
      {STATE_COPY[event.registration_state] && (
        <Badge bg={event.registration_state === 'waitlist' ? 'warning' : 'dark'} className="border border-secondary-subtle">
          {STATE_COPY[event.registration_state]}
        </Badge>
      )}
    </div>
  )
}

/** List layout: the ticket stub — date, cover, details, action. */
function EventRow({ event, user }) {
  const date = dateParts(event.next_session_at)
  return (
    <div className="ticket-row ticket-row-link">
      <div className="ticket-date">
        {date ? (<><span className="month">{date.month}</span><span className="day">{date.day}</span></>) : <span className="month">Date TBA</span>}
      </div>
      <EventCover event={event} variant="thumb" />
      <div className="ticket-body">
        <EventBadges event={event} />
        <h3>
          {/* The stretched link makes the whole ticket clickable without
              nesting the action buttons inside a link. */}
          <Link to={`/events/${event.id}`} className="stretched-link event-title-link">{event.title}</Link>
        </h3>
        <p className="text-secondary small mb-2">
          {event.next_session_at && formatDateTime(event.next_session_at)}
          {event.session_count > 1 && ` · ${event.session_count} sessions`}
        </p>
        <p className="text-secondary small mb-2 line-clamp-2">{event.description}</p>
        <SeatMeter event={event} />
      </div>
      <div className="ticket-stub">
        <EventAction event={event} user={user} />
      </div>
    </div>
  )
}

/** Grid layout: cover first, the date pinned on it like a torn calendar page. */
function EventCard({ event, user }) {
  const date = dateParts(event.next_session_at)
  return (
    <article className="event-card">
      <div className="event-card-media">
        <EventCover event={event} variant="card-top" />
        {date && (
          <span className="event-card-date" aria-hidden="true">
            <span className="month">{date.month}</span>
            <span className="day">{date.day}</span>
          </span>
        )}
      </div>
      <div className="event-card-body">
        <EventBadges event={event} />
        <h3 className="event-card-title">
          <Link to={`/events/${event.id}`} className="stretched-link event-title-link">{event.title}</Link>
        </h3>
        <p className="event-card-time">
          <i className="bi bi-calendar3" aria-hidden="true" />
          {event.next_session_at ? formatDateTime(event.next_session_at) : 'Date to be announced'}
          {event.session_count > 1 && ` · ${event.session_count} sessions`}
        </p>
        {event.description && <p className="event-card-description line-clamp-2">{event.description}</p>}
        <div className="mt-auto">
          <SeatMeter event={event} compact />
        </div>
      </div>
      <div className="event-card-footer">
        <EventAction event={event} user={user} />
      </div>
    </article>
  )
}
