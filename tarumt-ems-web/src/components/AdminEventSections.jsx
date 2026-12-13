import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'
import { formatDateTime } from '../lib/format'
import AdminEventTable from './AdminEventTable'

const emptyCategory = { id: null, name: '', description: '' }
const phaseLabels = {
  pending: 'Pending', approved: 'Approved', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled',
}
const proposalDecisions = {
  approved: ['Approve Proposal', 'check-lg'],
  revision_requested: ['Request Revision', 'arrow-counterclockwise'],
  rejected: ['Reject Proposal', 'x-lg'],
}

function contains(value, search) {
  return String(value ?? '').toLowerCase().includes(search.trim().toLowerCase())
}

export function ReviewDialog({ title, name, remarksRequired, minRemarksLength = 1, submit, onClose }) {
  const ref = useRef(null)
  const titleId = useId()
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return <dialog className="admin-review-dialog" ref={ref} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <form onSubmit={async (event) => {
      event.preventDefault()
      if (busy || (remarksRequired && remarks.trim().length < minRemarksLength)) return
      setBusy(true)
      setError('')
      try {
        await submit(remarks.trim() || null)
        onClose()
      } catch (failure) {
        setError(getErrorMessage(failure, 'Could not complete the review.'))
      } finally {
        setBusy(false)
      }
    }}>
      <h2 id={titleId}>{title}</h2>
      <p>{name}</p>
      <label>{remarksRequired ? 'Remarks' : 'Remarks (Optional)'}
        <textarea value={remarks} minLength={remarksRequired ? minRemarksLength : undefined} maxLength={1000} required={remarksRequired}
          disabled={busy} onChange={(event) => setRemarks(event.target.value)} />
      </label>
      {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
      <footer>
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className={title.startsWith('Reject') || title.startsWith('Suspend') ? 'danger-solid' : 'primary'}
          disabled={busy || (remarksRequired && remarks.trim().length < minRemarksLength)}>{busy ? 'Saving…' : title}</button>
      </footer>
    </form>
  </dialog>
}

export function AdminEventCategories({ categories, onChanged }) {
  const { confirm, notify } = useUi()
  const [search, setSearch] = useState('')
  const [eventCount, setEventCount] = useState('')
  const [form, setForm] = useState(emptyCategory)
  const [busy, setBusy] = useState(false)
  const fields = [
    { label: 'Category Name', value: (row) => row.name, className: 'venue-name' },
    { label: 'Description', value: (row) => row.description || '—' },
    { label: 'Events', value: (row) => row.events_count ?? 0 },
  ]
  async function save(event) {
    event.preventDefault()
    if (busy || !form.name.trim()) return
    setBusy(true)
    const payload = { name: form.name.trim(), description: form.description.trim() || null }
    try {
      if (form.id) await api.put(`/admin/categories/${form.id}`, payload)
      else await api.post('/admin/categories', payload)
      notify(form.id ? 'Category updated.' : 'Category created.')
      setForm(emptyCategory)
      await onChanged()
    } catch (error) {
      notify(getErrorMessage(error, 'Could not save the category.'), 'error')
    } finally {
      setBusy(false)
    }
  }
  async function remove(category) {
    if (busy || !await confirm({ title: 'Delete Category', message: `Delete ${category.name}?`, confirmLabel: 'Delete Category', danger: true })) return
    setBusy(true)
    try {
      await api.delete(`/admin/categories/${category.id}`)
      if (form.id === category.id) setForm(emptyCategory)
      notify('Category deleted.')
      await onChanged()
    } catch (error) {
      notify(getErrorMessage(error, 'Could not delete the category.'), 'error')
    } finally {
      setBusy(false)
    }
  }
  return <>
    <section className="directory venue-filter-panel" aria-label="Category Filters">
      <div className="fields filters admin-category-filter">
        <label>Category Name<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Event Count<input type="number" min="0" step="1" value={eventCount}
          onChange={(event) => setEventCount(event.target.value)} /></label>
        <button className="subtle" type="button" onClick={() => { setSearch(''); setEventCount('') }}>Clear Filters</button>
      </div>
    </section>
    <section className="directory venue-filter-panel" aria-label={form.id ? 'Edit Category' : 'Add Category'}>
      <form onSubmit={save}>
        <fieldset className="fields filters admin-resource-form admin-category-form" disabled={busy}>
          <label>Category Name<input id="admin-category-name" value={form.name} required maxLength={100}
            onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label>Description<input value={form.description} maxLength={255} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <div className="admin-resource-form-actions">
            {form.id && <button type="button" onClick={() => setForm(emptyCategory)}>Cancel</button>}
            <button type="submit" className="primary">{form.id ? 'Save Changes' : 'Add Category'}</button>
          </div>
        </fieldset>
      </form>
    </section>
    <AdminEventTable label="Categories" columns={fields} rows={categories.filter((row) => contains(row.name, search) && (eventCount === '' || Number(row.events_count ?? 0) === Number(eventCount)))}
      actions={(row) => <>
        <button type="button" title="Edit" aria-label={`Edit ${row.name}`} disabled={busy} onClick={() => {
          setForm({ id: row.id, name: row.name, description: row.description ?? '' })
          document.getElementById('admin-category-name')?.focus()
        }}><i className="bi bi-pencil" aria-hidden="true" /></button>
        <button type="button" title="Delete" aria-label={`Delete ${row.name}`} className="danger" disabled={busy}
          onClick={() => remove(row)}><i className="bi bi-trash" aria-hidden="true" /></button>
      </>} />
  </>
}

export function AdminEventProposals({ proposals, onChanged }) {
  const { notify } = useUi()
  const [filters, setFilters] = useState({ name: '', organizer: '', category: '' })
  const [review, setReview] = useState(null)
  const categories = [...new Set(proposals.map((row) => row.category?.name).filter(Boolean))].sort()
  const rows = proposals.filter((row) => contains(row.title, filters.name) &&
    contains(row.organizer?.full_name, filters.organizer) && (!filters.category || filters.category === row.category?.name))
  const fields = [
    { label: 'Event Name', value: (row) => row.title || 'Untitled Event', className: 'venue-name' },
    { label: 'Organizer', value: (row) => row.organizer?.full_name },
    { label: 'Category', value: (row) => row.category?.name },
    { label: 'Updated At', value: (row) => row.updated_at, render: (row) => row.updated_at ? formatDateTime(row.updated_at) : '—' },
  ]
  return <>
    <section className="directory venue-filter-panel" aria-label="Proposal Filters">
      <div className="fields filters admin-resource-grid">
        <label>Event Name<input type="search" value={filters.name} onChange={(event) => setFilters({ ...filters, name: event.target.value })} /></label>
        <label>Organizer<input type="search" value={filters.organizer} onChange={(event) => setFilters({ ...filters, organizer: event.target.value })} /></label>
        <label>Category<select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}>
          <option value="">All Categories</option>
          {categories.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <button type="button" className="subtle" onClick={() => setFilters({ name: '', organizer: '', category: '' })}>Clear Filters</button>
      </div>
    </section>
    <AdminEventTable label="Pending Proposals" columns={fields} rows={rows} actions={(row) => <>
      <Link className="venue-view-link" title="View Details" aria-label={`View details for ${row.title || 'untitled event'}`}
        to={`/admin/events/${row.id}?from=pending`}><i className="bi bi-eye" aria-hidden="true" /></Link>
      {Object.entries(proposalDecisions).map(([decision, [title, icon]]) => (
        <button type="button" className={decision === 'rejected' ? 'danger' : undefined} key={decision} title={title}
          aria-label={`${title} for ${row.title || 'untitled event'}`} onClick={() => setReview({ row, decision, title })}>
          <i className={`bi bi-${icon}`} aria-hidden="true" />
        </button>
      ))}
    </>} />
    {review && <ReviewDialog title={review.title} name={review.row.title || 'Untitled Event'}
      remarksRequired={review.decision !== 'approved'} onClose={() => setReview(null)} submit={async (remarks) => {
        await api.patch(`/admin/events/${review.row.id}/review`, { decision: review.decision, remarks })
        notify(review.decision === 'revision_requested' ? 'Revision requested.' : `Proposal ${review.decision}.`)
        await onChanged()
      }} />}
  </>
}

export function AdminEventVenueBookings({ bookings, onChanged }) {
  const { notify } = useUi()
  const [filters, setFilters] = useState({ id: '', venue: '', event: '', status: '' })
  const [review, setReview] = useState(null)
  const rows = bookings.filter((row) => contains(row.id, filters.id) &&
    (contains(row.venue?.venue_name, filters.venue) || contains(row.venue_id, filters.venue.replace(/^VN0*/i, ''))) &&
    (contains(row.event?.title, filters.event) || contains(row.event_id, filters.event)) &&
    (!filters.status || filters.status === row.status))
  const fields = [
    { label: 'Booking ID', value: (row) => row.id },
    { label: 'Venue', value: (row) => row.venue?.venue_name, className: 'venue-name' },
    { label: 'Event', value: (row) => row.event?.title },
    { label: 'Starts At', value: (row) => row.start_datetime, render: (row) => row.start_datetime ? formatDateTime(row.start_datetime) : '—' },
    { label: 'Ends At', value: (row) => row.end_datetime, render: (row) => row.end_datetime ? formatDateTime(row.end_datetime) : '—' },
    { label: 'Status', value: (row) => row.status, render: (row) =>
      <span className={`status booking-${row.status}`}>{phaseLabels[row.status] ?? row.status}</span> },
  ]
  return <>
    <section className="directory venue-filter-panel" aria-label="Venue Booking Filters">
      <div className="fields filters booking-filters">
        {[['id', 'Booking ID'], ['venue', 'Venue'], ['event', 'Event']].map(([field, label]) => (
          <label key={field}>{label}<input type="search" placeholder={field === 'id' ? undefined : 'ID or name'}
            value={filters[field]} onChange={(event) => setFilters({ ...filters, [field]: event.target.value })} /></label>
        ))}
        <label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
          <option value="">All Statuses</option>
          {Object.entries(phaseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button type="button" className="subtle" onClick={() => setFilters({ id: '', venue: '', event: '', status: '' })}>Clear Filters</button>
      </div>
    </section>
    <AdminEventTable label="Venue Bookings" columns={fields} rows={rows} actions={(row) => row.status === 'pending' && <>
      <button type="button" title="Approve" aria-label={`Approve booking ${row.id}`} onClick={() => setReview({ row, decision: 'approved' })}>
        <i className="bi bi-check-lg" aria-hidden="true" />
      </button>
      <button type="button" className="danger" title="Reject" aria-label={`Reject booking ${row.id}`} onClick={() => setReview({ row, decision: 'rejected' })}>
        <i className="bi bi-x-lg" aria-hidden="true" />
      </button>
    </>} />
    {review && <ReviewDialog title={review.decision === 'approved' ? 'Approve Booking' : 'Reject Booking'}
      name={`${review.row.venue?.venue_name ?? 'Venue'} · ${review.row.event?.title ?? 'Event'}`}
      onClose={() => setReview(null)} submit={async (remarks) => {
        await api.patch(`/admin/venue-bookings/${review.row.id}/review`, { decision: review.decision, remarks })
        notify(`Venue booking ${review.decision}.`)
        await onChanged()
      }} />}
  </>
}
