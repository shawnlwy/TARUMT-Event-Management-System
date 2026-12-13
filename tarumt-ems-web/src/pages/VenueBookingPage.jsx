/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios, { getErrorMessage } from '../api/client'
import { ReviewDialog } from '../components/AdminEventSections'
import PageHeader from '../components/PageHeader'
import FeedbackDialog from '../components/FeedbackDialog'
import VenueBookingForm from '../components/VenueBookingForm'
import VenueBookingDetails, { BookingDate } from '../components/VenueBookingDetails'
import VenuePagination from '../components/VenuePagination'
import { useUi } from '../context/useUi'
import '../styles/venue.css'
import '../styles/admin-directory.css'

const defaultSort = { field: 'updated_at', direction: 'descending' }
const emptyFilters = { id: '', event: '', status: '' }
const statuses = ['pending', 'approved', 'completed', 'rejected', 'cancelled']
const columns = [
  ['id', 'Booking ID'],
  ['venue', 'Venue Name'],
  ['event_title', 'Event'],
  ['starts_at', 'Starts At'],
  ['ends_at', 'Ends At'],
  ['status', 'Status'],
]
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function sortValue(booking, field) {
  if (field === 'venue') return booking.venue?.venue_name ?? ''
  if (field.endsWith('_at')) return Date.parse(booking[field]) || 0
  return booking[field]
}

function matchesText(value, query) {
  return String(value ?? '').toLowerCase().includes(query.trim().toLowerCase())
}

function matchesVenue(venue, query) {
  const term = query.trim()
  if (/^vn\d+$/i.test(term)) return venue?.venue_code.toLowerCase() === term.toLowerCase()
  return matchesText(venue?.venue_name, term) || String(venue?.venue_id ?? '') === term
}

export default function VenueBookingPage() {
  const [params, setParams] = useSearchParams()
  const { confirm } = useUi()
  const creating = params.has('create')
  const venueFilter = params.get('venue') ?? ''
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [review, setReview] = useState(null)
  const [checking, setChecking] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [sort, setSort] = useState(defaultSort)
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const [viewedBooking, setViewedBooking] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    axios.get('/api/venue-bookings', { signal: controller.signal })
      .then(({ data }) => {
        const ids = new Set(data.map((booking) => booking.id))
        setBookings((current) => [...current.filter((booking) => !ids.has(booking.id)), ...data])
      })
      .catch(() => {
        if (!controller.signal.aborted) setListError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const hasFilters = Boolean(venueFilter.trim() || Object.values(filters).some((value) => value.trim()))
  const filtered = bookings.filter((booking) =>
    matchesText(booking.id, filters.id) &&
    matchesVenue(booking.venue, venueFilter) &&
    (matchesText(booking.event_title, filters.event) || String(booking.event_id ?? '') === filters.event.trim()) &&
    (!filters.status || booking.status === filters.status),
  )
  const sorted = filtered.toSorted((left, right) => {
    const a = sortValue(left, sort.field)
    const b = sortValue(right, sort.field)
    const order = typeof a === 'number' ? a - b : collator.compare(a, b)
    return (sort.direction === 'ascending' ? order : -order) || right.id - left.id
  })
  const lastPage = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const visible = sorted.slice(firstRecord, firstRecord + pageSize)

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }))
    setRequestedPage(1)
  }

  function sortBy(field) {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'ascending' ? 'descending' : 'ascending',
    }))
    setRequestedPage(1)
  }

  function setVenueFilter(value) {
    setParams((current) => {
      if (value) current.set('venue', value)
      else current.delete('venue')
      return current
    }, { replace: true })
    setRequestedPage(1)
  }

  function closeCreateBooking() {
    setParams((current) => {
      current.delete('create')
      current.delete('venueId')
      return current
    }, { replace: true })
  }

  function bookingCreated(booking) {
    setBookings((current) => [booking, ...current.filter((item) => item.id !== booking.id)])
    setSort(defaultSort)
    setRequestedPage(1)
    setNotice('Created booking ' + booking.id + '.')
    closeCreateBooking()
  }

  async function startReview(booking, decision) {
    if (decision === 'rejected') {
      setReview({ booking, decision, conflicts: [] })
      return
    }

    setChecking(true)
    try {
      const { data } = await axios.get('/api/admin/venue-bookings/' + booking.id + '/review-conflicts')
      setReview({ booking, decision, conflicts: data.data })
    } catch (failure) {
      setError(getErrorMessage(failure, 'Could not check booking conflicts.'))
    } finally {
      setChecking(false)
    }
  }

  async function refreshBookings() {
    try {
      const { data } = await axios.get('/api/venue-bookings')
      setBookings(data)
      setViewedBooking((current) => current && (data.find(({ id }) => id === current.id) ?? current))
      setListError(false)
    } catch {
      setListError(true)
      setViewedBooking(null)
    }
  }


  async function submitReview(remarks) {
    const { booking, decision, conflicts } = review
    const { data } = await axios.patch('/api/admin/venue-bookings/' + booking.id + '/review', {
      decision, remarks,
      ...(decision === 'approved' ? { confirmed_conflict_ids: conflicts.map(({ id }) => id) } : {}),
    })
    const rejectedCount = data.auto_rejected_ids.length
    const message = 'Booking #' + booking.id + ' ' + decision + '.'

    await refreshBookings()
    setNotice(rejectedCount ? message + ' ' + rejectedCount + ' conflicting pending booking(s) automatically rejected.' : message)
  }

  async function completeBooking(booking) {
    if (completing) return
    const accepted = await confirm({
      title: booking ? 'Complete Booking' : 'Complete Non-Event Bookings',
      message: booking
        ? 'Mark booking #' + booking.id + ' as Completed? This approved booking has ended.'
        : 'Mark all Approved bookings with no linked event and an end time that has passed as Completed? This applies across all pages and filters.',
      confirmLabel: booking ? 'Complete Booking' : 'Complete All Eligible Bookings',
    })
    if (!accepted) return

    setCompleting(true)
    try {
      const endpoint = booking
        ? '/api/venue-bookings/' + booking.id + '/complete'
        : '/api/admin/venue-bookings/complete-non-event'
      const { data } = await axios.patch(endpoint)
      await refreshBookings()
      const count = data.completed_count
      setNotice(booking ? 'Booking #' + booking.id + ' completed.'
        : count ? count + (count === 1 ? ' non-event booking completed.' : ' non-event bookings completed.')
          : 'No eligible non-event bookings to complete.')
    } catch (failure) {
      setError(getErrorMessage(failure, 'Could not complete the booking.'))
    } finally {
      setCompleting(false)
    }
  }


  function reviewActions(booking) {
    return booking.status === 'pending' && <>
      <button type="button" title="Approve" aria-label={'Approve booking ' + booking.id} disabled={checking}
        onClick={() => startReview(booking, 'approved')}><i className="bi bi-check-lg" aria-hidden="true" /></button>
      <button type="button" title="Reject" aria-label={'Reject booking ' + booking.id} className="danger" disabled={checking}
        onClick={() => startReview(booking, 'rejected')}><i className="bi bi-x-lg" aria-hidden="true" /></button>
    </>
  }


  return <main className="venue-module">
    <PageHeader title={creating ? 'Create Booking' : viewedBooking ? 'Booking #' + viewedBooking.id : 'Venue Booking'}
      subtitle={creating || viewedBooking ? undefined : 'Manage venue reservations and review booking history.'}
      actions={viewedBooking ? <button type="button" onClick={() => setViewedBooking(null)}>Back to Bookings</button>
        : !creating && <>
          <button type="button" className="subtle" disabled={completing} onClick={() => completeBooking()}>
            <i className="bi bi-check2-all me-1" aria-hidden="true" /> Complete Non-Event Bookings
          </button>
          <button className="primary" type="button" onClick={() => setParams((current) => {
            current.set('create', '1')
            return current
          })}><i className="bi bi-plus-lg me-1" aria-hidden="true" /> Create Booking</button>
        </>} />
    {notice && <FeedbackDialog variant="success" messages={[notice]} onClose={() => setNotice('')} />}
    {error && <FeedbackDialog variant="error" messages={[error]} onClose={() => setError('')} />}
    {review && <ReviewDialog title={review.decision === 'approved' ? 'Approve Booking' : 'Reject Booking'}
      name={'Booking #' + review.booking.id + ' · ' + (review.booking.venue?.venue_name ?? 'Venue')}
      maxRemarksLength={500} remarksRequired={review.decision === 'rejected'}
      onClose={() => setReview(null)} submit={submitReview}>
      {review.decision === 'approved' && (review.conflicts.length > 0 ? (
        <div className="alert alert-warning">
          <p>Approving reserves this time and automatically rejects the following overlapping pending bookings. Each will receive a remark identifying the approved booking.</p>
          <ul className="mb-0">{review.conflicts.map((booking) => <li key={booking.id}>
            #{booking.id} · {booking.venue_name}{booking.event_title && ' · ' + booking.event_title}
          </li>)}</ul>
        </div>
      ) : <p>No overlapping pending bookings were found.</p>)}
    </ReviewDialog>}
    {creating ? <VenueBookingForm key={params.get('venueId') ?? ''} initialVenueId={params.get('venueId') ?? ''}
      onCancel={closeCreateBooking} onCreated={bookingCreated} />
      : viewedBooking ? <VenueBookingDetails booking={viewedBooking} /> : <>
      <section className="directory venue-filter-panel" aria-label="Booking Filters">
        <div className="fields filters booking-filters">
          <label>Booking ID<input type="search" value={filters.id} onChange={(event) => changeFilter('id', event.target.value)} /></label>
          <label>Venue<input type="search" placeholder="ID or name" value={venueFilter} onChange={(event) => setVenueFilter(event.target.value)} /></label>
          <label>Event<input type="search" placeholder="ID or name" value={filters.event} onChange={(event) => changeFilter('event', event.target.value)} /></label>
          <label>Status<select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}>
            <option value="">All Statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
          </select></label>
          <button type="button" className="subtle" onClick={() => {
            setFilters(emptyFilters)
            setVenueFilter('')
            setRequestedPage(1)
          }}>Clear Filters</button>
        </div>
      </section>
      <section className="directory" aria-label="Venue Booking List">
        {loading ? <p className="list-message" role="status">Loading bookings…</p> : listError
          ? <p className="list-message" role="alert">Could not load venue bookings.</p>
          : <>
            <div className="table-wrap">
              <table className="venue-table">
                <thead><tr>
                  {columns.map(([field, label]) => {
                    const active = sort.field === field
                    const icon = active ? (sort.direction === 'ascending' ? 'arrow-up' : 'arrow-down') : 'arrow-down-up'
                    return <th key={field} scope="col" aria-sort={active ? sort.direction : undefined}>
                      <button type="button" className="venue-sort" aria-label={`Sort by ${label}`} onClick={() => sortBy(field)}>
                        {label}<i className={`bi bi-${icon}`} aria-hidden="true" />
                      </button>
                    </th>
                  })}
                  <th scope="col">Actions</th>
                </tr></thead>
                <tbody>{visible.length ? visible.map((booking) => <tr key={booking.id}>
                  <td><span className="venue-code">{booking.id}</span></td>
                  <td className="venue-name">{booking.venue?.venue_name ?? '—'}</td>
                  <td>{booking.event_title ?? '—'}</td>
                  <td><BookingDate value={booking.starts_at} /></td>
                  <td><BookingDate value={booking.ends_at} /></td>
                  <td><span className={`status booking-${booking.status}`}>{booking.status}</span></td>
                  <td><div className="venue-row-actions">
                    <button type="button" title="View" aria-label={`View booking ${booking.id}`} onClick={() => {
                      setViewedBooking(booking)
                      window.scrollTo(0, 0)
                    }}>
                      <i className="bi bi-eye" aria-hidden="true" />
                    </button>
                    {reviewActions(booking)}
                    {booking.can_complete_non_event && (
                      <button type="button" title="Complete Booking" aria-label={'Complete booking ' + booking.id}
                        disabled={completing} onClick={() => completeBooking(booking)}>
                        <i className="bi bi-check2-circle" aria-hidden="true" />
                      </button>
                    )}
                  </div></td>
                </tr>) : <tr><td colSpan={columns.length + 1} className="booking-empty">
                  {hasFilters ? 'No matching bookings.' : 'No venue bookings yet.'}
                </td></tr>}</tbody>
              </table>
            </div>
            {visible.length > 0 && <VenuePagination label="Booking Pagination" page={page} lastPage={lastPage} pageSize={pageSize}
              firstRecord={firstRecord} visibleCount={visible.length} total={sorted.length}
              onSizeChange={setPageSize} onPageChange={setRequestedPage} />}
          </>}
      </section>
    </>}
  </main>
}
