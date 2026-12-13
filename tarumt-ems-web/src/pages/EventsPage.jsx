/**
 * Contributors: CHEE CHUUN MUN
 */

import { useCallback, useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import EventDetailModal from '../components/EventDetailModal'
import StatusBadge from '../components/StatusBadge'

export default function EventsPage({ notify }) {
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1 })
  const [filters, setFilters] = useState({
    status: 'published',
    search: '',
    category_id: '',
    requires_registration: '',
    date_from: '',
    date_to: '',
  })

  useEffect(() => {
    api.get('/categories').then(({ data }) => setCategories(data.data || [])).catch(() => {})
  }, [])

  const fetchEvents = useCallback(
    async (page = 1) => {
      try {
        const params = { page, per_page: 9 }
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== '') params[k] = v
        })
        const { data } = await api.get('/events', { params })
        setEvents(data.data || [])
        setMeta({ current_page: data.current_page || 1, last_page: data.last_page || 1 })
      } catch (err) {
        notify(getErrorMessage(err, 'Failed to load events.'), 'error')
      } finally {
        setLoading(false)
      }
    },
    [filters, notify]
  )

  useEffect(() => {
    let active = true
    const params = { page: 1, per_page: 9 }
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== '') params[k] = v
    })
    api
      .get('/events', { params })
      .then(({ data }) => {
        if (!active) return
        setEvents(data.data || [])
        setMeta({ current_page: data.current_page || 1, last_page: data.last_page || 1 })
      })
      .catch((err) => {
        if (active) notify(getErrorMessage(err, 'Failed to load events.'), 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [filters, notify])

  const openDetails = async (id) => {
    try {
      const { data } = await api.get(`/events/${id}`)
      setSelectedEvent(data.event)
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load event details.'), 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Campus Events</h1>
          <p className="page-subtitle">Browse published TARUMT events, schedules, and registration details.</p>
        </div>
      </div>

      <div className="tabs">
        <button
          className={`tab-btn ${filters.status === 'published' ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, status: 'published' }))}
        >
          Published Events
        </button>
        <button
          className={`tab-btn ${filters.status === 'completed' ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, status: 'completed' }))}
        >
          Completed Events &amp; Photo Galleries
        </button>
      </div>

      <div className="card filter-bar">
        <div className="form-group" style={{ flex: '2 1 200px' }}>
          <label>Search</label>
          <input
            placeholder="Title or description..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          />
        </div>
        <div className="form-group" style={{ flex: '1 1 160px' }}>
          <label>Category</label>
          <select
            value={filters.category_id}
            onChange={(e) => setFilters((f) => ({ ...f, category_id: e.target.value }))}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group" style={{ flex: '1 1 140px' }}>
          <label>Registration</label>
          <select
            value={filters.requires_registration}
            onChange={(e) => setFilters((f) => ({ ...f, requires_registration: e.target.value }))}
          >
            <option value="">Any</option>
            <option value="1">Ticketed / Reg</option>
            <option value="0">Walk-in</option>
          </select>
        </div>
        <div className="form-group" style={{ flex: '1 1 140px' }}>
          <label>From</label>
          <input
            type="date"
            value={filters.date_from}
            onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
          />
        </div>
        <div className="form-group" style={{ flex: '1 1 140px' }}>
          <label>To</label>
          <input
            type="date"
            value={filters.date_to}
            onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
          />
        </div>
        <button
          className="btn btn-secondary"
          onClick={() =>
            setFilters((f) => ({
              status: f.status,
              search: '',
              category_id: '',
              requires_registration: '',
              date_from: '',
              date_to: '',
            }))
          }
        >
          Reset
        </button>
      </div>

      {loading ? (
        <div className="card empty-state">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="card empty-state">No published events match your filters.</div>
      ) : (
        <div className="grid-cards">
          {events.map((ev) => (
            <div key={ev.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {ev.banner_images?.[0] && (
                <img
                  src={ev.banner_images[0].image_data}
                  alt={ev.title}
                  style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 8 }}
                />
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <span className="badge badge-indigo">{ev.category?.name || 'General'}</span>
                <StatusBadge status={ev.status} />
              </div>
              <div>
                <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.08rem' }}>{ev.title}</h3>
                {ev.series?.name && (
                  <div className="muted">
                    Series: {ev.series.name}
                    {ev.edition_label ? ` • ${ev.edition_label}` : ''}
                  </div>
                )}
              </div>
              <p className="muted" style={{ margin: 0, flex: 1 }}>
                {ev.description?.slice(0, 120)}
                {ev.description?.length > 120 ? '...' : ''}
              </p>
              {ev.schedules?.[0] && (
                <div className="muted">
                  Next session: {formatDateTime(ev.schedules[0].start_datetime)}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
                <span className="muted">{ev.organizer?.full_name}</span>
                <button className="btn btn-primary btn-sm" onClick={() => openDetails(ev.id)}>
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {meta.last_page > 1 && (
        <div className="actions-row" style={{ justifyContent: 'center', marginTop: '1.5rem' }}>
          <button
            className="btn btn-secondary btn-sm"
            disabled={meta.current_page <= 1}
            onClick={() => fetchEvents(meta.current_page - 1)}
          >
            Previous
          </button>
          <span className="muted">
            Page {meta.current_page} of {meta.last_page}
          </span>
          <button
            className="btn btn-secondary btn-sm"
            disabled={meta.current_page >= meta.last_page}
            onClick={() => fetchEvents(meta.current_page + 1)}
          >
            Next
          </button>
        </div>
      )}

      <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </div>
  )
}
