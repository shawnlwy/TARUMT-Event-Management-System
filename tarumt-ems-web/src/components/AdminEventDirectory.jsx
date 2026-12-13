/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import AdminEventTable from './AdminEventTable'

const emptyFilters = { name: '', organizer: '', category: '', status: '' }
const statusLabel = (status) => status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
const matches = (value, filter) => (value ?? '').toLowerCase().includes(filter.trim().toLowerCase())
const columns = [
  { label: 'Event Name', value: (row) => row.title || 'Untitled Event', className: 'venue-name' },
  { label: 'Organizer', value: (row) => row.organizer?.full_name },
  { label: 'Category', value: (row) => row.category?.name },
  { label: 'Status', value: (row) => row.status, render: (row) => <span className="status">{statusLabel(row.status)}</span> },
]

export default function AdminEventDirectory({ events, onSuspend }) {
  const [filters, setFilters] = useState(emptyFilters)
  const statuses = [...new Set(events.map((event) => event.status))].sort()
  const categories = [...new Set(events.map((event) => event.category?.name).filter(Boolean))].sort()
  const rows = events.filter((event) =>
    matches(event.title, filters.name) && matches(event.organizer?.full_name, filters.organizer) &&
    (!filters.status || filters.status === event.status) &&
    (!filters.category || filters.category === event.category?.name))

  return <>
    <section className="directory venue-filter-panel" aria-label="Event Filters">
      <div className="fields filters admin-event-filter-grid">
        <label>Event Name<input type="search" value={filters.name} onChange={(event) => setFilters({ ...filters, name: event.target.value })} /></label>
        <label>Organizer<input type="search" value={filters.organizer} onChange={(event) => setFilters({ ...filters, organizer: event.target.value })} /></label>
        <label>Category<select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}>
          <option value="">All Categories</option>
          {categories.map((value) => <option key={value}>{value}</option>)}
        </select></label>
        <label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
          <option value="">All Statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
        </select></label>
        <button className="subtle" type="button" onClick={() => setFilters(emptyFilters)}>Clear Filters</button>
      </div>
    </section>
    <AdminEventTable label="All Events" rows={rows} columns={columns} actions={(event) => {
      const name = event.title || 'untitled event'
      return <>
        <Link className="venue-view-link" title="View Details" aria-label={`View details for ${name}`}
          to={`/admin/events/${event.id}`}><i className="bi bi-eye" aria-hidden="true" /></Link>
        {['approved', 'published'].includes(event.status) &&
          <button type="button" className="danger" title="Suspend" aria-label={`Suspend ${name}`}
            onClick={() => onSuspend(event)}><i className="bi bi-pause-circle" aria-hidden="true" /></button>}
        {event.requires_registration && <>
          <Link className="venue-view-link" title="View Participants" aria-label={`View participants for ${name}`}
            to={`/events/${event.id}/participants?from=admin-events`}><i className="bi bi-people" aria-hidden="true" /></Link>
          <Link className="venue-view-link" title="Attendance Report" aria-label={`Attendance report for ${name}`}
            to={`/events/${event.id}/report`}><i className="bi bi-bar-chart" aria-hidden="true" /></Link>
        </>}
      </>
    }} />
  </>
}
