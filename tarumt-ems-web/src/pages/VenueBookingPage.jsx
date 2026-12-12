import { useEffect, useState } from 'react'
import axios from '../api/client'
import PageHeader from '../components/PageHeader'
import VenueBookingDetails, { BookingDate } from '../components/VenueBookingDetails'
import VenuePagination from '../components/VenuePagination'
import '../styles/venue.css'

const defaultSort = { field: 'updated_at', direction: 'descending' }
const emptyFilters = { id: '', venue: '', event: '', status: '' }
const statuses = ['pending', 'approved', 'rejected', 'cancelled']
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

export default function VenueBookingPage() {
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
      .then(({ data }) => setBookings(data))
      .catch(() => {
        if (!controller.signal.aborted) setListError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const hasFilters = Object.values(filters).some((value) => value.trim())
  const filtered = bookings.filter((booking) =>
    matchesText(booking.id, filters.id) &&
    matchesText(booking.venue?.venue_name, filters.venue) &&
    matchesText(booking.event_title, filters.event) &&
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

  return <main className="venue-module">
    <PageHeader title="Venue Booking" />
    {viewedBooking ? <VenueBookingDetails booking={viewedBooking} onBack={() => setViewedBooking(null)} /> : <>
      <section className="directory venue-filter-panel" aria-label="Booking Filters">
        <div className="fields filters booking-filters">
          <label>Booking ID<input type="search" value={filters.id} onChange={(event) => changeFilter('id', event.target.value)} /></label>
          <label>Venue Name<input type="search" value={filters.venue} onChange={(event) => changeFilter('venue', event.target.value)} /></label>
          <label>Event<input type="search" value={filters.event} onChange={(event) => changeFilter('event', event.target.value)} /></label>
          <label>Status<select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}>
            <option value="">All Statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
          </select></label>
          {hasFilters && <button type="button" className="subtle" onClick={() => {
            setFilters(emptyFilters)
            setRequestedPage(1)
          }}>Clear Filters</button>}
        </div>
      </section>
      <section className="directory" aria-label="Venue Booking List">
        {loading ? <p className="list-message" role="status">Loading bookings…</p> : listError
          ? <p className="list-message" role="alert">Could not load venue bookings.</p>
          : visible.length ? <>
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
                <tbody>{visible.map((booking) => <tr key={booking.id}>
                  <td><span className="venue-code">{booking.id}</span></td>
                  <td className="venue-name">{booking.venue?.venue_name ?? '—'}</td>
                  <td>{booking.event_title}</td>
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
                </tr>)}</tbody>
              </table>
            </div>
            <VenuePagination label="Booking Pagination" page={page} lastPage={lastPage} pageSize={pageSize}
              firstRecord={firstRecord} visibleCount={visible.length} total={sorted.length}
              onSizeChange={setPageSize} onPageChange={setRequestedPage} />
          </> : <p className="list-message">{hasFilters ? 'No matching bookings.' : 'No venue bookings yet.'}</p>}
      </section>
    </>}
  </main>
}
