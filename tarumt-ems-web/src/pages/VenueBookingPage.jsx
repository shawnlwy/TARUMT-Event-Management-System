import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios from '../api/client'
import PageHeader from '../components/PageHeader'
import FeedbackDialog from '../components/FeedbackDialog'
import VenueBookingForm from '../components/VenueBookingForm'
import VenueBookingDetails, { BookingDate } from '../components/VenueBookingDetails'
import VenuePagination from '../components/VenuePagination'
import '../styles/venue.css'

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
  ['updated_at', 'Updated At'],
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
  const creating = params.has('create')
  const venueFilter = params.get('venue') ?? ''
  const [notice, setNotice] = useState('')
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

  return <main className="venue-module">
    <PageHeader title={creating ? 'Create Booking' : 'Venue Booking'}
      subtitle={creating || viewedBooking ? undefined : 'Manage venue reservations and review booking history.'}
      actions={!creating && !viewedBooking && <button className="primary" type="button" onClick={() => {
        setParams((current) => {
          current.set('create', '1')
          return current
        })
      }}><i className="bi bi-plus-lg me-1" aria-hidden="true" /> Create Booking</button>} />
    {notice && <FeedbackDialog variant="success" messages={[notice]} onClose={() => setNotice('')} />}
    {creating ? <VenueBookingForm key={params.get('venueId') ?? ''} initialVenueId={params.get('venueId') ?? ''}
      onCancel={closeCreateBooking} onCreated={bookingCreated} />
      : viewedBooking ? <VenueBookingDetails booking={viewedBooking} onBack={() => setViewedBooking(null)} /> : <>
      <section className="directory venue-filter-panel" aria-label="Booking Filters">
        <div className="fields filters booking-filters">
          <label>Booking ID<input type="search" value={filters.id} onChange={(event) => changeFilter('id', event.target.value)} /></label>
          <label>Venue<input type="search" placeholder="ID or name" value={venueFilter} onChange={(event) => setVenueFilter(event.target.value)} /></label>
          <label>Event<input type="search" placeholder="ID or name" value={filters.event} onChange={(event) => changeFilter('event', event.target.value)} /></label>
          <label>Status<select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}>
            <option value="">All Statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
          </select></label>
          {hasFilters && <button type="button" className="subtle" onClick={() => {
            setFilters(emptyFilters)
            setVenueFilter('')
          }}>Clear Filters</button>}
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
                  <td><BookingDate value={booking.updated_at} /></td>
                  <td><div className="venue-row-actions">
                    <button type="button" title="View" aria-label={`View booking ${booking.id}`} onClick={() => {
                      setViewedBooking(booking)
                      window.scrollTo(0, 0)
                    }}>
                      <i className="bi bi-eye" aria-hidden="true" />
                    </button>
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
