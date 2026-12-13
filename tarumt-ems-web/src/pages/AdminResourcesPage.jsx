/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import AdminResourceBookings from '../components/AdminResourceBookings'
import PageHeader from '../components/PageHeader'
import ResourceFormModal from '../components/ResourceFormModal'
import VenuePagination from '../components/VenuePagination'
import { useUi } from '../context/useUi'
import { BOOKED_STATUSES, approvedQuantity } from '../lib/resourceAllocationFlow'
import '../styles/venue.css'
import '../styles/admin-directory.css'
import '../styles/resource-flow.css'

// Loads every allocation across all events, flattened and tagged with its event.
async function fetchAllocations(signal) {
  const rows = []
  for (let page = 1; ; page++) {
    const { data } = await api.get('/admin/events', { params: { summary: 1, per_page: 50, page }, signal })
    data.data.forEach((event) => {
      ;(event.resource_allocations ?? []).forEach((allocation) => {
        rows.push({
          ...allocation,
          event: { id: event.id, title: event.title, status: event.status, organizer: event.organizer?.full_name ?? null },
        })
      })
    })
    if (page >= data.last_page) return rows
  }
}

const SECTIONS = [
  ['resources', 'Resources'],
  ['bookings', 'Bookings & returns'],
]
const statuses = { available: 'Available', maintenance: 'Maintenance', retired: 'Retired' }
const emptyFilters = { name: '', category: '', status: '' }
const columns = [
  ['name', 'Resource Name'], ['category', 'Category'], ['total_quantity', 'Total Quantity'], ['status', 'Status'],
]
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

export default function AdminResourcesPage() {
  const { confirm, notify } = useUi()
  const [params, setParams] = useSearchParams()
  const section = SECTIONS.some(([value]) => value === params.get('view')) ? params.get('view') : 'resources'
  const setSection = (value) => setParams({ view: value }, { replace: true })

  const [resources, setResources] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const [formTarget, setFormTarget] = useState(null) // null = closed, 'new' = create, resource = edit
  const [busyId, setBusyId] = useState(null)
  const [sort, setSort] = useState({ field: 'name', direction: 'ascending' })
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const [allocations, setAllocations] = useState(null)
  const [bookingError, setBookingError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get('/resources', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResources(data.data) })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load resources.'))
      })
    return () => controller.abort()
  }, [])

  const loadBookings = async (signal) => {
    try {
      const rows = await fetchAllocations(signal)
      if (!signal?.aborted) setAllocations(rows)
    } catch (error) {
      if (!signal?.aborted) setBookingError(getErrorMessage(error, 'Could not load resource bookings.'))
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    loadBookings(controller.signal)
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Per resource: quantity currently out and requests waiting for review.
  const usage = useMemo(() => {
    const map = new Map()
    ;(allocations ?? []).forEach((allocation) => {
      const entry = map.get(allocation.resource_id) ?? { booked: 0, awaiting: 0 }
      if (BOOKED_STATUSES.includes(allocation.status)) entry.booked += approvedQuantity(allocation)
      if (allocation.status === 'pending') entry.awaiting += allocation.quantity_requested
      map.set(allocation.resource_id, entry)
    })
    return map
  }, [allocations])

  const categories = useMemo(
    () => [...new Set((resources ?? []).map((resource) => resource.category).filter(Boolean))].sort(collator.compare),
    [resources],
  )

  const visibleResources = (resources ?? [])
    .filter((resource) => resource.name.toLowerCase().includes(filters.name.trim().toLowerCase()))
    .filter((resource) => !filters.category || resource.category === filters.category)
    .filter((resource) => !filters.status || resource.status === filters.status)
    .sort((a, b) => {
      const order = collator.compare(a[sort.field] ?? '', b[sort.field] ?? '')
      return (sort.direction === 'ascending' ? order : -order) || a.id - b.id
    })
  const lastPage = Math.max(1, Math.ceil(visibleResources.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const rows = visibleResources.slice(firstRecord, firstRecord + pageSize)

  function filter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }))
    setRequestedPage(1)
  }

  const handleSaved = (saved, isEdit) => {
    setResources((current) => [...(current ?? []).filter((resource) => resource.id !== saved.id), saved])
    setFormTarget(null)
    if (isEdit) loadBookings()
  }

  async function deleteResource(resource) {
    if (busyId) return
    const accepted = await confirm({
      title: 'Delete Resource',
      message: `Delete ${resource.name}? This is blocked if it has active bookings.`,
      confirmLabel: 'Delete Resource',
      danger: true,
    })
    if (!accepted) return
    setBusyId(resource.id)
    try {
      await api.delete(`/admin/resources/${resource.id}`)
      setResources((current) => current.filter((item) => item.id !== resource.id))
      notify('Resource deleted.')
    } catch (error) {
      notify(getErrorMessage(error, 'Could not delete the resource.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const resourceView = (
    <>
      <section className="directory venue-filter-panel" aria-label="Resource Filters">
        <div className="fields filters admin-resource-grid">
          <label>Resource Name<input type="search" value={filters.name} onChange={(event) => filter('name', event.target.value)} /></label>
          <label>Category
            <select value={filters.category} onChange={(event) => filter('category', event.target.value)}>
              <option value="">All Categories</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label>Status
            <select value={filters.status} onChange={(event) => filter('status', event.target.value)}>
              <option value="">All Statuses</option>
              {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" className="subtle" onClick={() => { setFilters(emptyFilters); setRequestedPage(1) }}>Clear Filters</button>
        </div>
      </section>

      <div className="resource-inline-row" style={{ justifyContent: 'flex-end', margin: '0.75rem 0' }}>
        <button type="button" className="primary" onClick={() => setFormTarget('new')} disabled={resources === null}>
          <i className="bi bi-plus-lg" aria-hidden="true" /> Add resource
        </button>
      </div>

      <section className="directory" aria-label="Resource List">
        {loadError ? <p className="list-message" role="alert">{loadError}</p>
          : resources === null ? <p className="list-message" role="status">Loading resources…</p> : <>
            <div className="table-wrap">
              <table className="venue-table">
                <thead><tr>
                  {columns.map(([field, label]) => {
                    const active = field === sort.field
                    const icon = active ? (sort.direction === 'ascending' ? 'arrow-up' : 'arrow-down') : 'arrow-down-up'
                    return <th key={field} scope="col" aria-sort={active ? sort.direction : undefined}>
                      <button type="button" className="venue-sort" aria-label={`Sort by ${label}`} onClick={() => {
                        setSort({ field, direction: active && sort.direction === 'ascending' ? 'descending' : 'ascending' })
                        setRequestedPage(1)
                      }}>{label}<i className={`bi bi-${icon}`} aria-hidden="true" /></button>
                    </th>
                  })}
                  <th scope="col">In use now</th>
                  <th scope="col">Awaiting review</th>
                  <th scope="col">Actions</th>
                </tr></thead>
                <tbody>{rows.length ? rows.map((resource) => (
                  <tr key={resource.id}>
                    <td className="venue-name">{resource.name}</td>
                    <td>{resource.category || '—'}</td>
                    <td>{resource.total_quantity}</td>
                    <td><span className={`status ${resource.status === 'available' ? 'active' : resource.status}`}>{statuses[resource.status]}</span></td>
                    <td>{allocations === null ? '…' : usage.get(resource.id)?.booked ?? 0}</td>
                    <td>{allocations === null ? '…' : usage.get(resource.id)?.awaiting ?? 0}</td>
                    <td><div className="venue-row-actions">
                      <button type="button" title="Edit" aria-label={`Edit ${resource.name}`} disabled={busyId === resource.id} onClick={() => setFormTarget(resource)}>
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </button>
                      <button type="button" className="danger" title="Delete" aria-label={`Delete ${resource.name}`} disabled={busyId === resource.id}
                        onClick={() => deleteResource(resource)}><i className="bi bi-trash" aria-hidden="true" /></button>
                    </div></td>
                  </tr>
                )) : <tr><td colSpan={columns.length + 3} className="booking-empty">No resources found.</td></tr>}</tbody>
              </table>
            </div>
            {rows.length > 0 && <VenuePagination label="Resource Pagination" page={page} lastPage={lastPage} pageSize={pageSize}
              firstRecord={firstRecord} visibleCount={rows.length} total={visibleResources.length}
              onSizeChange={setPageSize} onPageChange={setRequestedPage} />}
          </>}
      </section>
    </>
  )

  const bookingsView = (
    <section className="directory" aria-label="Resource Bookings">
      {bookingError && <p className="list-message" role="alert">{bookingError}</p>}
      {allocations === null && !bookingError
        ? <p className="list-message" role="status">Loading bookings…</p>
        : allocations && <AdminResourceBookings
          allocations={allocations}
          resources={resources ?? []}
          notify={notify}
          onChanged={() => loadBookings()}
        />}
    </section>
  )

  return (
    <main className="venue-module admin-resource-page">
      <PageHeader title="Resources" subtitle="Manage equipment, inventory quantities, bookings and returns." />

      <nav className="venue-tabs admin-event-tabs" aria-label="Resource Sections">
        {SECTIONS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={section === value} onClick={() => setSection(value)}>{label}</button>
        ))}
      </nav>

      {section === 'resources' ? resourceView : bookingsView}

      {formTarget && (
        <ResourceFormModal
          resource={formTarget === 'new' ? null : formTarget}
          categories={categories}
          onClose={() => setFormTarget(null)}
          onSaved={handleSaved}
        />
      )}
    </main>
  )
}
