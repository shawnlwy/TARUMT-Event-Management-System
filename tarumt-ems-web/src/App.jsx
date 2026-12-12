import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import VenueBookingSchedule from './VenueBookingSchedule'
import VenueFloorPlan from './VenueFloorPlan'

const statuses = ['active', 'inactive', 'maintenance']
const venueTypes = ['Building', 'Hall', 'Classroom', 'Court']
const emptyVenue = {
  venue_name: '', venue_type: '', capacity: '', description: '', is_bookable: '',
}

function VenueFields({ venue, onChange, isChild = false, creating = false }) {
  const set = (field, value) => onChange({ ...venue, [field]: value })
  const legacyType = !creating && venue.venue_type && !venueTypes.includes(venue.venue_type)

  return (
    <div className="fields">
      <label>Venue name<input required maxLength={150} value={venue.venue_name} onChange={(event) => set('venue_name', event.target.value)} /></label>
      <label>Venue type
        <select required value={venue.venue_type} onChange={(event) => set('venue_type', event.target.value)}>
          <option value="" disabled>Select a venue type</option>
          {legacyType && <option value={venue.venue_type}>{venue.venue_type}</option>}
          {venueTypes.map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label>Capacity<input required type="number" min={0} max={4294967295} value={venue.capacity} onChange={(event) => set('capacity', event.target.value)} /></label>
      {isChild &&
        <label>Floor<input required={creating} maxLength={255} value={venue.floor} onChange={(event) => set('floor', event.target.value)} /></label>
      }
      {creating ? <label>Bookable
        <select required value={venue.is_bookable} onChange={(event) => set('is_bookable', event.target.value)}>
          <option value="" disabled>Select booking availability</option>
          <option value="1">Yes</option>
          <option value="0">No</option>
        </select>
      </label> : <label className="check">
        <input type="checkbox" checked={venue.status !== 'inactive' && venue.is_bookable} disabled={venue.status === 'inactive'} onChange={(event) => set('is_bookable', event.target.checked)} />
        Bookable
      </label>}
      <label className="wide"><span>Description <small className="optional">(optional)</small></span><textarea maxLength={16000} value={venue.description} onChange={(event) => set('description', event.target.value)} /></label>
    </div>
  )
}

function App() {
  const [venues, setVenues] = useState([])
  const [listError, setListError] = useState('')
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [bookable, setBookable] = useState('')
  const [creating, setCreating] = useState(false)
  const [venue, setVenue] = useState(emptyVenue)
  const [children, setChildren] = useState([])
  const [includeChildren, setIncludeChildren] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [viewId, setViewId] = useState(null)
  const [venueTab, setVenueTab] = useState('details')
  const [floorPlanVenueId, setFloorPlanVenueId] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [actionError, setActionError] = useState('')
  const [editVenue, setEditVenue] = useState(null)
  const [editing, setEditing] = useState(false)
  const [editErrors, setEditErrors] = useState([])
  const nextChildId = useRef(0)
  const deleteDialog = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    axios.get('/api/venues', { signal: controller.signal })
      .then(({ data }) => setVenues(data))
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
  const types = [...new Set(venues.map((item) => item.venue_type))].sort()
  const term = search.trim().toLowerCase()
  const hasFilters = Boolean(term || type || status || bookable)
  const overview = [
    ['Total venues', venues.length, 'total'],
    ['Active venues', venues.filter((item) => item.status === 'active').length, 'active'],
    ['Bookable venues', venues.filter((item) => item.is_bookable).length, 'bookable'],
    ['Under maintenance', venues.filter((item) => item.status === 'maintenance').length, 'maintenance'],
  ]
  const filteredVenues = venues.filter((item) =>
    (!status || item.status === status) &&
    (!type || item.venue_type === type) &&
    (!bookable || item.is_bookable === (bookable === 'yes')) &&
    [item.venue_code, item.venue_name, item.floor ?? ''].some((value) => value.toLowerCase().includes(term)),
  )

  async function saveVenue(event) {
    event.preventDefault()
    setSaving(true)
    setErrors([])
    setNotice('')
    try {
      const { data } = await axios.post('/api/venues', {
        ...venue,
        children: includeChildren ? children.map(({ venue: child }) => child) : [],
      })
      const { children: savedChildren, ...savedVenue } = data
      setVenues((current) => [
        ...current,
        savedVenue,
        ...savedChildren,
      ])
      setNotice(`Created ${savedVenue.venue_code} · ${savedVenue.venue_name}.`)
      resetForm()
      setSearch('')
      setStatus('')
      setType('')
      setBookable('')
    } catch (error) {
      const validation = error.response?.data?.errors
      setErrors(validation ? Object.values(validation).flat() : ['Could not save the venue. Check your connection and refresh the venue list before retrying.'])
    } finally {
      setSaving(false)
    }
  }

  function viewVenue(item) {
    setViewId(item.venue_id)
    setVenueTab('details')
    setEditVenue(null)
    setEditErrors([])
    window.scrollTo(0, 0)
  }

  function openEditor(item) {
    viewVenue(item)
    setEditVenue({ ...item, floor: item.floor ?? '', description: item.description ?? '' })
  }

  function backToDirectory() {
    resetForm()
    setViewId(null)
    setEditVenue(null)
    setEditErrors([])
  }

  function venueActions(item) {
    return <div className="actions">
      <button type="button" onClick={() => viewVenue(item)} disabled={editing}>View</button>
      <button type="button" onClick={() => openEditor(item)} disabled={editing || deleting}>Edit</button>
      <button className="danger" type="button" onClick={() => {
        setPendingDelete(item)
        setActionError('')
        deleteDialog.current.showModal()
      }} disabled={editing || deleting}>Delete</button>
    </div>
  }

  async function saveEdit(event) {
    event.preventDefault()
    setEditing(true)
    setEditErrors([])
    setNotice('')
    try {
      const { venue_id: id, venue_name, venue_type, capacity, floor, description, is_bookable, status } = editVenue
      const { data } = await axios.put(`/api/venues/${id}`, {
        venue_name, venue_type, capacity, floor, description, is_bookable, status,
      })
      const affectedIds = new Set(data.venue_ids)
      setVenues((current) => current.map((item) => {
        if (item.venue_id === id) return data.venue
        return affectedIds.has(item.venue_id) ? { ...item, status: 'inactive', is_bookable: false } : item
      }))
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
    setActionError('')
    setNotice('')
    try {
      const { data } = await axios.delete(`/api/venues/${item.venue_id}`)
      const affectedIds = new Set(data.venue_ids)
      setVenues((current) => current.map((row) => affectedIds.has(row.venue_id)
        ? { ...row, status: 'inactive', is_bookable: false }
        : row))
      setNotice(`${item.venue_code} and its child venues are now inactive and unbookable.`)
      deleteDialog.current.close()
    } catch (error) {
      setActionError(error.response?.status === 409
        ? error.response.data.message
        : 'Could not delete the venue. Refresh the list before retrying.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Application">
        <div className="brand"><span className="brand-mark">T</span><div>TAR UMT<small>Event Management System</small></div></div>
        <nav aria-label="Management"><a href="#venue-list" aria-current={creating || viewedVenue ? undefined : 'page'} onClick={(event) => {
          if (!creating && !viewedVenue) return
          event.preventDefault()
          if (!saving && !editing) backToDirectory()
        }}><span className="nav-mark" aria-hidden="true" />Venues</a></nav>
      </aside>
      <main>
        <header className="page-header">
          {viewedVenue ? <>
            <div><h1>{editVenue ? `Edit ${viewedVenue.venue_name}` : viewedVenue.venue_name}</h1><p className="venue-code">{viewedVenue.venue_code}</p></div>
            <div className="actions">
              <button type="button" onClick={backToDirectory} disabled={editing}>Back to venues</button>
              {!editVenue && <button className="primary" type="button" onClick={() => openEditor(viewedVenue)}>Edit venue</button>}
            </div>
          </> : creating ? <>
            <div><h1>Create venue</h1><p>Venue IDs are assigned automatically on save.</p></div>
            <button type="button" onClick={resetForm} disabled={saving}>Back to venues</button>
          </> : <>
            <div><h1>Venue management</h1><p>Manage campus venues, floors, and booking availability.</p></div>
            <button className="primary" type="button" onClick={() => setCreating(true)} disabled={loading || !!listError}><span aria-hidden="true">＋</span> Create venue</button>
          </>}
        </header>

        {!creating && !viewedVenue && <dl className="overview" aria-label="Venue overview">
          {overview.map(([label, count, tone]) => <div key={label} className={tone}>
            <dt>{label}</dt><dd>{loading || listError ? '—' : count}</dd>
          </div>)}
        </dl>}

      {notice && <p className="notice" role="status">{notice}</p>}
      <dialog className="delete-dialog" ref={deleteDialog} aria-labelledby="delete-title" onCancel={(event) => {
        if (deleting) event.preventDefault()
      }}>
        <h2 id="delete-title">Delete venue?</h2>
        {pendingDelete && <p><strong>{pendingDelete.venue_name}</strong> and all its child venues will become inactive and unbookable.</p>}
        {actionError && <p role="alert">{actionError}</p>}
        <div className="actions dialog-actions">
          <button type="button" onClick={() => deleteDialog.current.close()} disabled={deleting}>Cancel</button>
          <button className="danger-solid" type="button" onClick={deleteVenue} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete venue'}</button>
        </div>
      </dialog>
      {viewedVenue && <nav className="venue-tabs" aria-label="Venue sections">
        <button type="button" aria-pressed={venueTab === 'details'} onClick={() => setVenueTab('details')}>Details</button>
        <button type="button" aria-pressed={venueTab === 'bookings'} disabled={editing} onClick={() => setVenueTab('bookings')}>Booking</button>
        <button type="button" aria-pressed={venueTab === 'floor-plan'} disabled={editing} onClick={() => {
          setFloorPlanVenueId(viewId)
          setVenueTab('floor-plan')
        }}>Floor plan</button>
      </nav>}
      {viewedVenue && venueTab === 'bookings' && <VenueBookingSchedule key={viewId} venueId={viewId} />}
      {viewedVenue && floorPlanVenueId === viewId && <div hidden={venueTab !== 'floor-plan'}>
        <VenueFloorPlan key={viewId} venueId={viewId} />
      </div>}
      {viewedVenue && venueTab === 'details' && <>
        {editVenue ? <form className="create-panel" onSubmit={saveEdit}>
          <fieldset disabled={editing}>
            <legend>Venue details</legend>
            <label>Status
              <select value={editVenue.status} onChange={(event) => setEditVenue({ ...editVenue, status: event.target.value })}>
                {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            {editVenue.status === 'inactive' && <p>Saving as inactive also makes all child venues inactive and unbookable.</p>}
            <VenueFields venue={editVenue} onChange={setEditVenue} isChild={editVenue.parent_venue_id != null} />
          </fieldset>
          {editErrors.length > 0 && <ul role="alert">{editErrors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
          <div className="actions">
            <button type="button" onClick={() => setEditVenue(null)} disabled={editing}>Cancel</button>
            <button className="primary" type="submit" disabled={editing}>{editing ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form> : <section className="create-panel" aria-labelledby="venue-details-title">
          <h2 id="venue-details-title">Venue details</h2>
          <dl className="venue-details">
            <dt>Type</dt><dd>{viewedVenue.venue_type}</dd>
            <dt>Parent venue</dt><dd>{viewedParent
              ? <button type="button" className="subtle" onClick={() => viewVenue(viewedParent)}>{viewedParent.venue_name}</button>
              : '—'}</dd>
            <dt>Floor</dt><dd>{viewedVenue.floor || '—'}</dd>
            <dt>Capacity</dt><dd>{viewedVenue.capacity}</dd>
            <dt>Description</dt><dd>{viewedVenue.description || '—'}</dd>
            <dt>Status</dt><dd><span className={`status ${viewedVenue.status}`}>{viewedVenue.status}</span></dd>
            <dt>Bookable</dt><dd>{viewedVenue.is_bookable ? 'Yes' : 'No'}</dd>
          </dl>
        </section>}
        {viewedChildren.length > 0 && <section className="create-panel" aria-labelledby="child-venue-title">
          <h2 id="child-venue-title">Child venues</h2>
          <ul className="child-venues">{viewedChildren.map((child) => <li key={child.venue_id}>
            <div><strong>{child.venue_name}</strong><p><span className="venue-code">{child.venue_code}</span> · {child.venue_type}{child.floor && ` · Floor ${child.floor}`}</p></div>
            <span className={`status ${child.status}`}>{child.status}</span>
            {venueActions(child)}
          </li>)}</ul>
        </section>}
      </>}
      {!viewedVenue && (creating ? <form className="create-panel" onSubmit={saveVenue}>
        <fieldset disabled={saving}>
          <legend>Main venue</legend>
          <VenueFields venue={venue} onChange={setVenue} creating />
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={includeChildren} disabled={saving} onChange={(event) => {
            setIncludeChildren(event.target.checked)
            if (event.target.checked && children.length === 0) addChild()
          }} />
          Add child venues or floors
        </label>
        {includeChildren && <fieldset disabled={saving}>
          <legend>Child venues and floors</legend>
          {children.map((child, index) => <fieldset key={child.key}>
            <legend>Child venue {index + 1}</legend>
            <VenueFields venue={child.venue} isChild creating onChange={(updated) =>
              setChildren((current) => current.map((item) => item.key === child.key ? { ...item, venue: updated } : item))} />
            <button type="button" onClick={() => setChildren((current) => current.filter((item) => item.key !== child.key))}>Remove child</button>
          </fieldset>)}
          <button type="button" onClick={addChild} disabled={children.length >= 50}>Add another child</button>
        </fieldset>}
        {errors.length > 0 && <ul role="alert">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
        <div className="actions">
          <button type="button" onClick={resetForm} disabled={saving}>Cancel</button>
          <button className="primary" type="submit" disabled={saving || (includeChildren && children.length === 0)}>{saving ? 'Saving…' : 'Save venue'}</button>
        </div>
      </form> : <section className="directory" aria-labelledby="venue-list">
        <div className="section-heading">
          <h2 id="venue-list">Venue directory</h2>
          {!loading && !listError && <span>{filteredVenues.length} of {venues.length} venues</span>}
        </div>
        <div className="fields filters">
          <label>Search<input type="search" placeholder="Venue ID, name, or floor" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label>Type<select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All types</option>
            {types.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
          </select></label>
          <label>Bookable<select value={bookable} onChange={(event) => setBookable(event.target.value)}>
            <option value="">All venues</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select></label>
          {hasFilters && <button type="button" className="subtle" onClick={() => {
            setSearch('')
            setType('')
            setStatus('')
            setBookable('')
          }}>Clear filters</button>}
        </div>
        {listError && <p className="list-message" role="alert">{listError}</p>}
        {loading && <p className="list-message" role="status">Loading venues…</p>}
        {!loading && !listError && (filteredVenues.length ? <div className="table-wrap">
          <table className="venue-table">
            <thead><tr>{['Venue ID', 'Name', 'Type', 'Parent venue', 'Child venues', 'Capacity', 'Floor', 'Status', 'Bookable', 'Actions'].map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
            <tbody>{filteredVenues.map((item) => <tr key={item.venue_id}>
              <td><span className="venue-code">{item.venue_code}</span></td><td className="venue-name">{item.venue_name}</td><td>{item.venue_type}</td>
              <td>{venuesById.get(item.parent_venue_id)?.venue_name ?? '—'}</td><td>{item.has_children ? 'Yes' : 'No'}</td><td>{item.capacity}</td><td>{item.floor || '—'}</td>
              <td><span className={`status ${item.status}`}>{item.status}</span></td><td>{item.is_bookable ? 'Yes' : 'No'}</td>
              <td>{venueActions(item)}</td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty">
          <span className="empty-icon" aria-hidden="true">▥</span>
          <h3>{venues.length ? 'No matching venues' : 'No venues yet'}</h3>
          <p>{venues.length ? 'Try a different search or clear the filters.' : 'Create your first venue to start building the directory.'}</p>
          {!venues.length && !creating && <button className="primary" type="button" onClick={() => setCreating(true)}>Create venue</button>}
        </div>)}
      </section>)}
      </main>
    </div>
  )
}

export default App
