/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from '../api/client'
import { venueDisplayName } from '../lib/venueDisplayName'
import VenuePagination from './VenuePagination'
import { bookingDateTime, bookingTimes, bookingTimeValue, clockLabel, minutesFromValue } from '../lib/venueBookingTimes'

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const venueColumns = [
  ['venue_id', 'Venue ID'], ['venue_name', 'Venue Name'], ['venue_type', 'Venue Type'],
  ['floor', 'Floor'], ['max_capacity', 'Max Capacity'],
]

export default function VenueAvailabilitySearch({ organizer = false }) {
  const columns = organizer ? venueColumns.slice(1) : venueColumns
  const [params, setParams] = useSearchParams()
  const queryStartDate = params.get('startDate') ?? params.get('date') ?? ''
  const queryEndDate = params.get('endDate') ?? queryStartDate
  const queryStart = params.get('start')
  const queryEnd = params.get('end')
  const [startDate, setStartDate] = useState(queryStartDate)
  const [endDate, setEndDate] = useState(queryEndDate)
  const [startTime, setStartTime] = useState(() =>
    bookingTimes.find((time) => bookingTimeValue(time) === queryStart) ?? bookingTimes[0])
  const [selectedEndTime, setSelectedEndTime] = useState(() =>
    bookingTimes.find((time) => bookingTimeValue(time) === queryEnd) ?? bookingTimes[1])
  const sameDay = !endDate || endDate === startDate
  const endTimes = sameDay ? bookingTimes.filter((time) => time > startTime) : bookingTimes
  const endTime = endTimes.includes(selectedEndTime) ? selectedEndTime : endTimes[0]
  const periodReady = Boolean(startDate && endDate && endDate >= startDate && endTime !== undefined)
  const [response, setResponse] = useState(null)
  const [requestVersion, setRequestVersion] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const [sort, setSort] = useState({ field: organizer ? 'venue_name' : 'venue_id', direction: 'ascending' })

  const requestKey = queryStartDate && queryEndDate && queryStart && queryEnd
    ? [queryStartDate, queryStart, queryEndDate, queryEnd, requestVersion].join(':')
    : null
  const settled = requestKey && response?.key === requestKey ? response : null
  const searching = Boolean(requestKey && !settled)
  const results = settled?.venues
  const searchError = settled?.error
  const filterSearch = requestKey ? '?' + params.toString() : ''
  const venueDetailsPath = (id) => organizer ? '/organizer/venues/' + id + filterSearch : '/venues?view=' + id

  useEffect(() => {
    if (!requestKey) return
    const controller = new AbortController()
    axios.get('/api/venues/availability', {
      params: {
        starts_at: bookingDateTime(queryStartDate, minutesFromValue(queryStart)),
        ends_at: bookingDateTime(queryEndDate, minutesFromValue(queryEnd, { isEnd: true })),
      },
      signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setResponse({ key: requestKey, venues: data })
    }).catch((error) => {
      if (!controller.signal.aborted) setResponse({
        key: requestKey,
        error: error.response?.status === 422 ? error.response.data.message : 'Could not check venue availability. Please try again.',
      })
    })
    return () => controller.abort()
  }, [requestKey, queryStartDate, queryEndDate, queryStart, queryEnd])
  const sorted = results?.toSorted((left, right) => {
    const a = left[sort.field]
    const b = right[sort.field]
    if (a == null || a === '') return b == null || b === '' ? left.venue_id - right.venue_id : 1
    if (b == null || b === '') return -1
    const order = typeof a === 'number' ? a - b : collator.compare(a, b)
    return (sort.direction === 'ascending' ? order : -order) || left.venue_id - right.venue_id
  }) ?? []
  const lastPage = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const visible = sorted.slice(firstRecord, firstRecord + pageSize)

  function sortBy(field) {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'ascending' ? 'descending' : 'ascending',
    }))
    setRequestedPage(1)
  }

  function checkAvailability(event) {
    event.preventDefault()
    if (!periodReady) return
    setRequestedPage(1)
    setRequestVersion((version) => version + 1)
    setParams({ startDate, endDate, start: bookingTimeValue(startTime), end: bookingTimeValue(endTime) }, { replace: true })
  }
  return <>
      <section className="directory venue-overview-availability" aria-labelledby="availability-title">
        <div className="section-heading">
          <h2 id="availability-title">Venue Availability</h2>
        </div>
        <form className="venue-overview-search" onSubmit={checkAvailability}>
          <label>Start Date
            <input type="date" required value={startDate} onChange={(event) => {
              const date = event.target.value
              setStartDate(date)
              if (!endDate || endDate < date) setEndDate(date)
            }} />
          </label>
          <label>Start Time
            <select value={startTime} onChange={(event) => setStartTime(Number(event.target.value))}>
              {bookingTimes.map((time) => <option key={time} value={time}>{clockLabel(time)}</option>)}
            </select>
          </label>
          <label>End Date
            <input type="date" required value={endDate} min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <label>End Time
            <select value={endTime ?? ''} disabled={!endTimes.length}
              onChange={(event) => setSelectedEndTime(Number(event.target.value))}>
              {!endTimes.length && <option value="">Select a later date</option>}
              {endTimes.map((time) => <option key={time} value={time}>{clockLabel(time)}</option>)}
            </select>
          </label>
          <button className="primary" type="submit" disabled={searching || !periodReady}>{searching ? 'Checking…' : 'Check Availability'}</button>
        </form>
        {searchError && <p role="alert">{searchError}</p>}
      </section>

      {(searching || results) && <section className="directory" aria-label="Available Venues">
        {searching ? <p className="list-message" role="status">Checking availability…</p> : <>
          <div className="table-wrap">
            <table className={organizer ? 'venue-table organizer-availability-table' : 'venue-table'} aria-label="Available venues">
              <thead><tr>
                {columns.map(([field, label]) => {
                  const active = sort.field === field
                  const icon = active ? (sort.direction === 'ascending' ? 'arrow-up' : 'arrow-down') : 'arrow-down-up'
                  return <th key={field} scope="col" aria-sort={active ? sort.direction : undefined}>
                    <button type="button" className="venue-sort" aria-label={'Sort by ' + label} onClick={() => sortBy(field)}>
                      {label}<i className={'bi bi-' + icon} aria-hidden="true" />
                    </button>
                  </th>
                })}
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>{visible.length ? visible.map((venue) => (
                <tr key={venue.venue_id}>
                  {!organizer && <td><span className="venue-code">{venue.venue_code}</span></td>}
                  <td className="venue-name">{organizer
                    ? <Link className="organizer-venue-name" to={venueDetailsPath(venue.venue_id)}>{venueDisplayName(venue.venue_name)}</Link>
                    : venueDisplayName(venue.venue_name)}</td>
                  <td>{venue.venue_type}</td>
                  <td>{venue.floor || '—'}</td>
                  <td>{venue.max_capacity ?? '—'}</td>
                  <td><div className="venue-row-actions">
                    <Link className="venue-view-link" to={venueDetailsPath(venue.venue_id)}
                      title="View" aria-label={'View ' + venueDisplayName(venue.venue_name)}>
                      <i className="bi bi-eye" aria-hidden="true" />
                    </Link>
                  </div></td>
                </tr>
              )) : <tr><td colSpan={columns.length + 1} className="booking-empty">No venues available for this date and time range.</td></tr>}</tbody>
            </table>
          </div>
          {visible.length > 0 && <VenuePagination label="Available Venue Pagination" page={page}
            lastPage={lastPage} pageSize={pageSize} firstRecord={firstRecord} visibleCount={visible.length}
            total={sorted.length} onSizeChange={setPageSize} onPageChange={setRequestedPage} />}
        </>}
      </section>}
  </>
}
