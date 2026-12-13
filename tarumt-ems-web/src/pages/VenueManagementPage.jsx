/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from '../api/client'
import FeedbackDialog from '../components/FeedbackDialog'
import PageHeader from '../components/PageHeader'
import { FloorPlanImagePicker, FloorPlanTypeSelect } from '../components/FloorPlanControls'
import VenuePagination from '../components/VenuePagination'
import VenueStatusHistory from '../components/VenueStatusHistory'
import '../styles/venue.css'
import VenueBookingSchedule from '../VenueBookingSchedule'
import VenueFloorPlan from '../VenueFloorPlan'
import VenueFloorPlanPreview from '../components/VenueFloorPlanPreview'

const statuses = { active: 'Active', inactive: 'Inactive', maintenance: 'Maintenance' }
const venueTypes = ['Building', 'Hall', 'Classroom', 'Meeting Room', 'Laboratory', 'Court']
const venueColumns = [
  ['venue_id', 'Venue ID'], ['venue_name', 'Venue Name'], ['venue_type', 'Venue Type'],
  ['max_capacity', 'Max Capacity'], ['is_bookable', 'Bookable'], ['status', 'Status'], ['updated_at', 'Updated At'],
]
const venueCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const venueDateFormat = new Intl.DateTimeFormat('en-MY', { dateStyle: 'short', timeStyle: 'short' })
const defaultSort = { field: 'updated_at', direction: 'descending' }

const emptyVenue = {
  venue_name: '', venue_type: '', max_capacity: '', description: '', is_bookable: true, floor_plan_type: '',
}

function floorPlanLabel(type) {
  if (type === 'drawn') return 'Draw Floor Plan'
  if (type === 'upload') return 'Upload Floor Plan'
  return 'No Floor Plan'
}

function venueDate(value) {
  return value ? <time dateTime={value}>{venueDateFormat.format(new Date(value))}</time> : '—'
}

function normalizeVenue(venue) {
  return { ...venue, max_capacity: venue.max_capacity ?? venue.capacity ?? null }
}

function hasChildData(child) {
  return [child.venue_name, child.venue_type, child.max_capacity, child.floor, child.description, child.floor_plan_type]
    .some((value) => String(value ?? '').trim() !== '') || child.is_bookable !== emptyVenue.is_bookable
}

function VenueFields({ venue, onChange, isChild = false, creating = false, required = true }) {
  const set = (field, value) => onChange({ ...venue, [field]: value })
  const legacyType = !creating && venue.venue_type && !venueTypes.includes(venue.venue_type)
  const bookableAllowed = creating || venue.status === 'active'

  return (
    <div className="fields">
      <label>Venue Name<input required={required} maxLength={150} value={venue.venue_name} onChange={(event) => set('venue_name', event.target.value)} /></label>
      <label>Venue Type
        <select required={required} value={venue.venue_type} onChange={(event) => set('venue_type', event.target.value)}>
          <option value="" disabled>Select a venue type</option>
          {legacyType && <option value={venue.venue_type} disabled>{venue.venue_type}</option>}
          {venueTypes.map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label>Max Capacity<input required={required} type="number" min={0} max={4294967295} value={venue.max_capacity ?? ''} onChange={(event) => set('max_capacity', event.target.value)} /></label>
      <label className="venue-bookable">
        Bookable
        <span className="venue-bookable-control">
          <input className="venue-switch" type="checkbox" role="switch"
            checked={bookableAllowed && Boolean(venue.is_bookable)}
            disabled={!bookableAllowed}
            onChange={(event) => set('is_bookable', event.target.checked)} />
          <span aria-hidden="true">{bookableAllowed && venue.is_bookable ? 'Yes' : 'No'}</span>
        </span>
      </label>
      {isChild &&
        <label>Floor<input required={creating && required} maxLength={255} value={venue.floor} onChange={(event) => set('floor', event.target.value)} /></label>
      }
      {creating && <div className="wide venue-floor-choice">
        <FloorPlanTypeSelect value={venue.floor_plan_type}
          onChange={(type) => onChange({ ...venue, floor_plan_type: type, floorImage: null })} />
        {venue.floor_plan_type === 'drawn' && <VenueFloorPlan initialDraft={venue.drawing} onDraftSave={(drawing) => set('drawing', drawing)} />}
        {venue.floor_plan_type === 'upload' && <FloorPlanImagePicker fileName={venue.floorImage?.name}
          onChoose={(file) => set('floorImage', file)} />}
      </div>}
      {!creating && <>
        <div className="venue-edit-value"><span>Floor Plan Type</span><p>{floorPlanLabel(venue.floor_plan_type)}</p></div>
        <label>Status
          <select value={venue.status} onChange={(event) => set('status', event.target.value)}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="venue-edit-value"><span>Created At</span><p>{venueDate(venue.created_at)}</p></div>
        <div className="venue-edit-value"><span>Updated At</span><p>{venueDate(venue.updated_at)}</p></div>
      </>}
      <label className="wide"><span>Description {creating && <small className="optional">(optional)</small>}</span><textarea maxLength={16000} value={venue.description} onChange={(event) => set('description', event.target.value)} /></label>
    </div>
  )
}

async function venuePayload({ drawing, floorImage, ...venue }) {
  const payload = { ...venue, floor_plan_type: venue.floor_plan_type || null }
  if (venue.floor_plan_type === 'drawn' && drawing) return { ...payload, drawing }
  if (venue.floor_plan_type !== 'upload' || !floorImage) return payload
  if (floorImage.size > 2 * 1024 * 1024) throw new Error('Floor plan images must be 2 MB or smaller.')

  const floor_image = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Could not read the floor plan image. Please choose it again.'))
    reader.readAsDataURL(floorImage)
  })
  return { ...payload, floor_image }
}

export default function VenueManagementPage() {
  const [venues, setVenues] = useState([])
  const [listError, setListError] = useState('')
  const [loading, setLoading] = useState(true)
  const [venueIdFilter, setVenueIdFilter] = useState('')
  const [venueNameFilter, setVenueNameFilter] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [bookable, setBookable] = useState('')
  const [sort, setSort] = useState(defaultSort)
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [venue, setVenue] = useState(emptyVenue)
  const [children, setChildren] = useState([])
  const [includeChildren, setIncludeChildren] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [params, setParams] = useSearchParams()
  const viewId = Number(params.get('view')) || null
  const [venueTab, setVenueTab] = useState('details')
  const [deleting, setDeleting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [editVenue, setEditVenue] = useState(null)
  const [editing, setEditing] = useState(false)
  const [editErrors, setEditErrors] = useState([])
  const nextChildId = useRef(0)
  const deleteDialog = useRef(null)
  const statusDialog = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    axios.get('/api/venues', { signal: controller.signal })
      .then(({ data }) => setVenues(data.map(normalizeVenue)))
      .catch(() => {
        if (!controller.signal.aborted) setListError('Could not load venues. Check that the Laravel server is running.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  function addChild() {
    const key = nextChildId.current++
    setChildren((current) => [...current, { key, venue: { ...emptyVenue, floor: '' } }])
  }

  function resetForm() {
    setCreating(false)
    setVenue(emptyVenue)
    setChildren([])
    setIncludeChildren(false)
    setErrors([])
  }

  const venuesById = new Map(venues.map((item) => [item.venue_id, item]))
  const viewedVenue = venuesById.get(viewId)
  const viewedParent = viewedVenue && venuesById.get(viewedVenue.parent_venue_id)
  const viewedChildren = viewedVenue ? venues.filter((item) => item.parent_venue_id === viewId) : []
  const idTerm = venueIdFilter.trim().toLowerCase()
  const nameTerm = venueNameFilter.trim().toLowerCase()
  const filteredVenues = venues.filter((item) =>
    (!status || item.status === status) &&
    (!type || item.venue_type === type) &&
    (!bookable || item.is_bookable === (bookable === 'yes')) &&
    (item.venue_code.toLowerCase().includes(idTerm) || String(item.venue_id).includes(idTerm)) &&
    item.venue_name.toLowerCase().includes(nameTerm),
  )


  const sortedVenues = filteredVenues.toSorted((left, right) => {
    const a = left[sort.field]
    const b = right[sort.field]
    if (a == null || a === '') return b == null || b === '' ? left.venue_id - right.venue_id : 1
    if (b == null || b === '') return -1
    const order = sort.field === 'updated_at'
      ? Date.parse(a) - Date.parse(b)
      : typeof a === 'string' ? venueCollator.compare(a, b) : Number(a) - Number(b)
    if (sort.field === 'updated_at' && !order) return right.venue_id - left.venue_id
    return (sort.direction === 'ascending' ? order : -order) || left.venue_id - right.venue_id
  })
  const lastPage = Math.max(1, Math.ceil(sortedVenues.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const visibleVenues = sortedVenues.slice(firstRecord, firstRecord + pageSize)

  function sortBy(field) {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'ascending' ? 'descending' : 'ascending',
    }))
    setRequestedPage(1)
  }

  function changeFilter(setFilter, value) {
    setFilter(value)
    setRequestedPage(1)
  }

  function clearFilters() {
    setVenueIdFilter('')
    setVenueNameFilter('')
    setStatus('')
    setType('')
    setBookable('')
    setRequestedPage(1)
  }

  async function saveVenue(event) {
    event.preventDefault()
    if (event.currentTarget.querySelector('dialog[open]')) return
    setSaving(true)
    setErrors([])
    setNotice('')
    const childEntries = includeChildren
      ? children.map(({ venue: child }, index) => ({ child, number: index + 1 })).filter(({ child }) => hasChildData(child))
      : []
    try {
      const { data } = await axios.post('/api/venues', {
        ...await venuePayload(venue),
        children: await Promise.all(childEntries.map(({ child }) => venuePayload(child))),
      })
      const { children: savedChildren, ...savedVenue } = data
      setVenues((current) => [
        ...current,
        normalizeVenue(savedVenue),
        ...savedChildren.map(normalizeVenue),
      ])
      setNotice(`Created ${savedVenue.venue_code} · ${savedVenue.venue_name}.`)
      resetForm()
      clearFilters()
    } catch (error) {
      const validation = error.response?.data?.errors
      setErrors(validation ? Object.entries(validation).flatMap(([field, messages]) => {
        const match = /^children\.(\d+)(?:\.|$)/.exec(field)
        const entry = match && childEntries[Number(match[1])]
        if (!entry) return messages
        return messages.map((message) => message.includes('Child Venue')
          ? message.replace(/Child Venue \d+/, 'Child Venue ' + entry.number)
          : 'Child Venue ' + entry.number + ' — ' + message)
      }) : [error.response || !error.message ? 'Could not save the venue. Check your connection and refresh the venue list before retrying.' : error.message])
    } finally {
      setSaving(false)
    }
  }

  function viewVenue(item) {
    setParams((current) => {
      current.set('view', String(item.venue_id))
      return current
    }, { replace: true })
    setVenueTab('details')
    setEditVenue(null)
    setEditErrors([])
    window.scrollTo(0, 0)
  }

  function openEditor(item, tab = 'details') {
    viewVenue(item)
    setVenueTab(tab)
    setEditVenue({ ...item, floor: item.floor ?? '', description: item.description ?? '' })
  }

  function backToDirectory() {
    resetForm()
    setParams((current) => {
      current.delete('view')
      return current
    }, { replace: true })
    setEditVenue(null)
    setEditErrors([])
  }

  function venueActions(item) {
    return <div className="venue-row-actions">
      <button type="button" title="View" aria-label={`View ${item.venue_name}`} onClick={() => viewVenue(item)} disabled={editing}>
        <i className="bi bi-eye" aria-hidden="true" />
      </button>
      <button type="button" title="Edit" aria-label={`Edit ${item.venue_name}`} onClick={() => openEditor(item)} disabled={editing || deleting}>
        <i className="bi bi-pencil" aria-hidden="true" />
      </button>
      <button className="danger" type="button" title="Delete" aria-label={`Delete ${item.venue_name}`} onClick={() => {
        setPendingDelete(item)
          deleteDialog.current.showModal()
      }} disabled={editing || deleting}>
        <i className="bi bi-trash" aria-hidden="true" />
      </button>
    </div>
  }

  function relatedVenueList(headingId, title, items) {
    return (
      <section className="directory venue-related-directory" aria-labelledby={headingId}>
        <div className="section-heading"><h2 id={headingId}>{title}</h2></div>
        <div className="table-wrap">
          <table className="venue-table venue-related-table" aria-labelledby={headingId}>
            <thead><tr>
              {['Venue ID', 'Venue Name', 'Venue Type', 'Floor', 'Bookable', 'Status', 'Created At', 'Updated At', 'Actions'].map((label) =>
                <th key={label} scope="col">{label}</th>)}
            </tr></thead>
            <tbody>{items.map((item) => <tr key={item.venue_id}>
              <td><span className="venue-code">{item.venue_code}</span></td>
              <td className="venue-name">{item.venue_name}</td>
              <td>{item.venue_type}</td>
              <td>{item.floor || '—'}</td>
              <td>{item.is_bookable ? 'Yes' : 'No'}</td>
              <td className="venue-status-text">{statuses[item.status]}</td>
              <td>{venueDate(item.created_at)}</td>
              <td>{venueDate(item.updated_at)}</td>
              <td>{venueActions(item)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    )
  }

  function applyVenueUpdates(updatedVenues) {
    const updates = new Map(updatedVenues.map((item) => [item.venue_id, normalizeVenue(item)]))
    setVenues((current) => current.map((item) => updates.get(item.venue_id) ?? item))
    setSort(defaultSort)
    setRequestedPage(1)
  }

  function requestSaveEdit(event) {
    event.preventDefault()
    if (editVenue.status !== 'active' && editVenue.status !== viewedVenue.status) {
      statusDialog.current.showModal()
      return
    }
    saveEdit()
  }

  async function saveEdit() {
    setEditing(true)
    setEditErrors([])
    setNotice('')
    try {
      const { venue_id: id, venue_name, venue_type, max_capacity, floor, description, is_bookable, status } = editVenue
      const { data } = await axios.put(`/api/venues/${id}`, {
        venue_name, venue_type, max_capacity, floor, description, is_bookable, status,
      })
      applyVenueUpdates(data.venues)
      setNotice(`Updated ${data.venue.venue_code} · ${data.venue.venue_name}.`)
      setEditVenue(null)
    } catch (error) {
      const validation = error.response?.data?.errors
      const message = error.response?.status === 409
        ? error.response.data.message
        : 'Could not save the venue. Refresh the list before retrying.'
      setEditErrors(validation ? Object.values(validation).flat() : [message])
    } finally {
      setEditing(false)
    }
  }

  async function deleteVenue() {
    const item = pendingDelete
    setDeleting(true)
    setNotice('')
    try {
      const { data } = await axios.delete(`/api/venues/${item.venue_id}`)
      applyVenueUpdates(data.venues)
      setNotice(`${item.venue_code} and its child venues are now inactive and unbookable.`)
      deleteDialog.current.close()
    } catch (error) {
      deleteDialog.current.close()
      setEditErrors([error.response?.status === 409
        ? error.response.data.message
        : 'Could not delete the venue. Refresh the list before retrying.'])
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="venue-module">
      <main>
        {viewedVenue ? <PageHeader
          title={viewedVenue.venue_name}
          actions={<>
            <button type="button" onClick={backToDirectory} disabled={editing}>Back to Venues</button>
            {!editVenue && <button className="primary" type="button" onClick={() => openEditor(viewedVenue, venueTab === 'floor-plan' ? 'floor-plan' : 'details')}>Edit Venue</button>}
          </>}
        ><p className="venue-code">{viewedVenue.venue_code}</p></PageHeader> : creating ? <PageHeader
          title="Create Venue"
          actions={<button type="button" onClick={resetForm} disabled={saving}>Back to Venues</button>}
        /> : <PageHeader
          title="Venue Management"
          subtitle="Manage campus venues, floors, and booking availability."
          actions={<>
            <button className="primary" type="button" onClick={() => setCreating(true)} disabled={loading || !!listError}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Create Venue
            </button>
            <Link className="venue-overview-link" to="/venues/overview">
              <i className="bi bi-pie-chart me-1" aria-hidden="true" /> Venue Overview
            </Link>
          </>}
        />}

      {(notice || errors.length > 0 || editErrors.length > 0) && (
        <FeedbackDialog
          variant={notice ? 'success' : 'error'}
          messages={notice ? [notice] : [...errors, ...editErrors]}
          onClose={() => {
            setNotice('')
            setErrors([])
            setEditErrors([])
          }}
        />
      )}
      <dialog className="venue-confirm-dialog" ref={deleteDialog} aria-labelledby="delete-title" onCancel={(event) => {
        if (deleting) event.preventDefault()
      }}>
        <h2 id="delete-title">Delete Venue?</h2>
        {pendingDelete && <p><strong>{pendingDelete.venue_name}</strong> and all its child venues will become inactive and unbookable.</p>}
        <footer className="venue-confirm-actions">
          <button type="button" onClick={() => deleteDialog.current.close()} disabled={deleting}>Cancel</button>
          <button className="danger-solid" type="button" onClick={deleteVenue} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete Venue'}</button>
        </footer>
      </dialog>
      <dialog className="venue-confirm-dialog" ref={statusDialog} aria-labelledby="venue-status-confirm-title">
        <h2 id="venue-status-confirm-title">Confirm Status Change</h2>
        {editVenue && <p>
          <strong>{editVenue.venue_name}</strong> and all its child venues will become
          {' '}<strong className="venue-status-text">{statuses[editVenue.status]}</strong> and unbookable.
        </p>}
        <footer className="venue-confirm-actions">
          <button type="button" onClick={() => statusDialog.current.close()}>Cancel</button>
          <button className="primary" type="button" onClick={() => {
            statusDialog.current.close()
            saveEdit()
          }}>Save Changes</button>
        </footer>
      </dialog>
      {viewedVenue && <nav className="venue-tabs" aria-label="Venue sections">
        <button type="button" aria-pressed={venueTab === 'details'} onClick={() => setVenueTab('details')}>Details</button>
        <button type="button" aria-pressed={venueTab === 'bookings'} disabled={editing} onClick={() => setVenueTab('bookings')}>Booking</button>
        <button type="button" aria-pressed={venueTab === 'floor-plan'} disabled={editing} onClick={() => setVenueTab('floor-plan')}>Floor Plan</button>
        <button type="button" aria-pressed={venueTab === 'status-history'} disabled={editing} onClick={() => setVenueTab('status-history')}>Status History</button>
      </nav>}
      {viewedVenue && venueTab === 'status-history' && <VenueStatusHistory key={viewId} endpoint={'/api/venues/' + viewId + '/status-changes'} />}
      {viewedVenue && venueTab === 'bookings' && <VenueBookingSchedule key={viewId} venueId={viewId} venueCode={viewedVenue.venue_code} />}
      {viewedVenue && venueTab === 'floor-plan' && (editVenue
        ? <VenueFloorPlan key={viewId} venueId={viewId} onTypeSaved={(changes) => {
          setVenues((current) => current.map((item) => item.venue_id === viewId ? { ...item, ...changes } : item))
          setEditVenue((current) => current?.venue_id === viewId ? { ...current, ...changes } : current)
        }} />
        : <VenueFloorPlanPreview key={viewId} venueId={viewId} venueCode={viewedVenue.venue_code} />)}
      {viewedVenue && venueTab === 'details' && <>
        {editVenue ? <form className="venue-create" onSubmit={requestSaveEdit}>
          <fieldset className="create-panel venue-create-section venue-edit-fields" disabled={editing} aria-labelledby="venue-edit-title">
            <h2 id="venue-edit-title">{viewedParent ? 'Child Venue' : 'Main Venue'}</h2>
            <VenueFields venue={editVenue} onChange={setEditVenue} isChild={editVenue.parent_venue_id != null} />
          </fieldset>
          <div className="venue-create-actions">
            <button type="button" onClick={() => setEditVenue(null)} disabled={editing}>Cancel</button>
            <button className="primary" type="submit" disabled={editing}>{editing ? 'Saving…' : 'Save Changes'}</button>
          </div>
        </form> : <section className="create-panel venue-create-section" aria-labelledby="venue-details-title">
          <h2 id="venue-details-title">{viewedParent ? 'Child Venue' : 'Main Venue'}</h2>
          <dl className="fields venue-details">
            <div><dt>Venue Name</dt><dd>{viewedVenue.venue_name}</dd></div>
            <div><dt>Venue Type</dt><dd>{viewedVenue.venue_type}</dd></div>
            <div><dt>Max Capacity</dt><dd>{viewedVenue.max_capacity ?? '—'}</dd></div>
            <div><dt>Bookable</dt><dd>{viewedVenue.is_bookable ? 'Yes' : 'No'}</dd></div>
            {viewedParent && <div><dt>Floor</dt><dd>{viewedVenue.floor || '—'}</dd></div>}
            <div><dt>Floor Plan Type</dt><dd>{floorPlanLabel(viewedVenue.floor_plan_type)}</dd></div>
            <div><dt>Status</dt><dd className="venue-status-text">{statuses[viewedVenue.status]}</dd></div>
            <div><dt>Created At</dt><dd>{venueDate(viewedVenue.created_at)}</dd></div>
            <div><dt>Updated At</dt><dd>{venueDate(viewedVenue.updated_at)}</dd></div>
            <div className="wide"><dt>Description</dt><dd>{viewedVenue.description || '—'}</dd></div>
          </dl>
        </section>}
        {viewedParent && relatedVenueList('parent-venue-title', 'Parent Venue', [viewedParent])}
        {viewedChildren.length > 0 && relatedVenueList('child-venue-title', 'Child Venues', viewedChildren)}
      </>}
      {!viewedVenue && (creating ? <form className="venue-create" onSubmit={saveVenue}>
        <fieldset className="create-panel venue-create-section" disabled={saving} aria-labelledby="main-venue-heading">
          <h2 id="main-venue-heading">Main Venue</h2>
          <VenueFields venue={venue} onChange={setVenue} creating />
        </fieldset>

        <fieldset className="create-panel venue-create-section" disabled={saving} aria-labelledby="child-venues-heading">
          <div className="venue-create-heading">
            <h2 id="child-venues-heading">Child Venues</h2>
            <input className="venue-switch" type="checkbox" role="switch"
              aria-label="Child Venues" aria-controls="venue-child-fields"
              checked={includeChildren} onChange={(event) => {
                setIncludeChildren(event.target.checked)
                if (event.target.checked && children.length === 0) addChild()
              }} />
          </div>
          <div id="venue-child-fields" hidden={!includeChildren}>
            {includeChildren && children.map((child, index) => <fieldset className="venue-child-section" key={child.key}>
              <legend>Child Venue {index + 1}</legend>
              <VenueFields venue={child.venue} isChild creating required={hasChildData(child.venue)} onChange={(updated) =>
                setChildren((current) => current.map((item) => item.key === child.key ? { ...item, venue: updated } : item))} />
              <div className="venue-child-actions">
                <button type="button" onClick={() => setChildren((current) => current.filter((item) => item.key !== child.key))}>Remove Child</button>
                {index === children.length - 1 && <button type="button" onClick={addChild} disabled={children.length >= 50}>Add Another Child</button>}
              </div>
            </fieldset>)}
            {includeChildren && children.length === 0 && <div className="venue-child-actions">
              <button type="button" onClick={addChild}>Add Another Child</button>
            </div>}
          </div>
        </fieldset>
        <div className="venue-create-actions">
          <button type="button" onClick={resetForm} disabled={saving}>Cancel</button>
          <button className="primary" type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create Venue'}</button>
        </div>
      </form> : <>
      <section className="directory venue-filter-panel" aria-label="Venue Filters">
        <div className="fields filters">
          <label>Venue ID<input type="search" placeholder="e.g. VN001" value={venueIdFilter} onChange={(event) => changeFilter(setVenueIdFilter, event.target.value)} /></label>
          <label>Venue Name<input type="search" placeholder="e.g. Block A" value={venueNameFilter} onChange={(event) => changeFilter(setVenueNameFilter, event.target.value)} /></label>
          <label>Venue Type<select value={type} onChange={(event) => changeFilter(setType, event.target.value)}>
            <option value="">All Types</option>
            {venueTypes.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label>Bookable<select value={bookable} onChange={(event) => changeFilter(setBookable, event.target.value)}>
            <option value="">All Venues</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select></label>
          <label>Status<select value={status} onChange={(event) => changeFilter(setStatus, event.target.value)}>
            <option value="">All Statuses</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <button type="button" className="subtle" onClick={clearFilters}>Clear Filters</button>
        </div>
      </section>
      <section className="directory" aria-label="Venue List">
        {listError && <p className="list-message" role="alert">{listError}</p>}
        {loading && <p className="list-message" role="status">Loading venues…</p>}
        {!loading && !listError && (visibleVenues.length ? <><div className="table-wrap">
          <table className="venue-table">
            <thead><tr>
              {venueColumns.map(([field, label]) => {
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
            <tbody>{visibleVenues.map((item) => <tr key={item.venue_id}>
              <td><span className="venue-code">{item.venue_code}</span></td><td className="venue-name">{item.venue_name}</td><td>{item.venue_type}</td>
              <td>{item.max_capacity ?? '—'}</td>
              <td>{item.is_bookable ? 'Yes' : 'No'}</td><td><span className={`status ${item.status}`}>{statuses[item.status]}</span></td>
              <td>{venueDate(item.updated_at)}</td>
              <td>{venueActions(item)}</td>
            </tr>)}</tbody>
          </table>
        </div>
          <VenuePagination label="Venue Pagination" page={page} lastPage={lastPage} pageSize={pageSize}
            firstRecord={firstRecord} visibleCount={visibleVenues.length} total={sortedVenues.length}
            onSizeChange={setPageSize} onPageChange={setRequestedPage} />
        </> : <div className="empty">
          <span className="empty-icon" aria-hidden="true">▥</span>
          <h3>{venues.length ? 'No matching venues' : 'No venues yet'}</h3>
          <p>{venues.length ? 'Try a different search or clear the filters.' : 'Create your first venue to start building the directory.'}</p>
          {!venues.length && !creating && <button className="primary" type="button" onClick={() => setCreating(true)}>Create Venue</button>}
        </div>)}
      </section></>)}
      </main>
    </div>
  )
}
