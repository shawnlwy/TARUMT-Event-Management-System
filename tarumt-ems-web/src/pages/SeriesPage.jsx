import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api/client'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'

export default function SeriesPage({ notify }) {
  const { user } = useAuth()
  const [seriesList, setSeriesList] = useState([])
  const [loading, setLoading] = useState(true)
  const [coOrgUserId, setCoOrgUserId] = useState({})
  const [transferUserId, setTransferUserId] = useState({})
  const [attachInputs, setAttachInputs] = useState({})

  const fetchSeries = useCallback(async () => {
    try {
      const { data } = await api.get('/series')
      setSeriesList(data.data || [])
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load event series.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    let active = true
    api
      .get('/series')
      .then(({ data }) => {
        if (active) setSeriesList(data.data || [])
      })
      .catch((err) => {
        if (active) notify(getErrorMessage(err, 'Failed to load event series.'), 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [notify])

  const owned = seriesList.filter((s) => s.owner_id === user?.id)
  const assignedToMe = seriesList.filter((s) => s.owner_id !== user?.id)

  const grantCoOrganizer = async (seriesId) => {
    const uid = Number(coOrgUserId[seriesId])
    if (!uid) return
    try {
      await api.post(`/series/${seriesId}/co-organizers`, { user_id: uid })
      notify('Co-organizer pass granted.')
      setCoOrgUserId((p) => ({ ...p, [seriesId]: '' }))
      fetchSeries()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to grant co-organizer.'), 'error')
    }
  }

  const revokeCoOrganizer = async (seriesId, userId) => {
    try {
      await api.delete(`/series/${seriesId}/co-organizers/${userId}`)
      notify('Co-organizer removed.')
      fetchSeries()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to revoke co-organizer.'), 'error')
    }
  }

  const transferOwnership = async (seriesId) => {
    const uid = Number(transferUserId[seriesId])
    if (!uid) return
    if (!window.confirm(`Transfer ownership of this series to Organizer #${uid}?`)) return
    try {
      await api.patch(`/series/${seriesId}/transfer`, { new_owner_id: uid })
      notify('Series ownership transferred.')
      setTransferUserId((p) => ({ ...p, [seriesId]: '' }))
      fetchSeries()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to transfer ownership.'), 'error')
    }
  }

  const attachEvent = async (seriesId) => {
    const vals = attachInputs[seriesId] || {}
    if (!vals.event_id) return
    try {
      await api.post(`/series/${seriesId}/attach-event`, {
        event_id: Number(vals.event_id),
        edition_label: vals.edition_label || null,
      })
      notify('Past event attached to series.')
      setAttachInputs((p) => ({ ...p, [seriesId]: { event_id: '', edition_label: '' } }))
      fetchSeries()
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to attach event.'), 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Event Series &amp; Co-Organizers</h1>
          <p className="page-subtitle">Manage your owned series, single-event co-organizer passes, and past editions.</p>
        </div>
      </div>

      {loading ? (
        <div className="card empty-state">Loading series...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Series ({owned.length})</h3>
            {owned.length === 0 ? (
              <p className="muted">You do not own any series yet. Create one when proposing an event.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {owned.map((s) => (
                  <div key={s.id} className="session-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{s.name}</strong>
                      <StatusBadge status={s.status} />
                    </div>
                    {s.description && <div className="muted">{s.description}</div>}
                    <div className="muted">Total editions: {s.events_count ?? 0}</div>

                    <div className="form-row" style={{ alignItems: 'flex-end' }}>
                      <div className="form-group">
                        <label>Grant Co-Organizer Pass (User ID)</label>
                        <input
                          type="number"
                          min="1"
                          placeholder="Organizer User ID"
                          value={coOrgUserId[s.id] || ''}
                          onChange={(e) => setCoOrgUserId((p) => ({ ...p, [s.id]: e.target.value }))}
                        />
                      </div>
                      <div>
                        <button className="btn btn-primary btn-sm" onClick={() => grantCoOrganizer(s.id)}>
                          Grant Pass
                        </button>
                      </div>
                      <div className="form-group">
                        <label>Transfer Ownership (User ID)</label>
                        <input
                          type="number"
                          min="1"
                          placeholder="New Owner User ID"
                          value={transferUserId[s.id] || ''}
                          onChange={(e) => setTransferUserId((p) => ({ ...p, [s.id]: e.target.value }))}
                        />
                      </div>
                      <div>
                        <button className="btn btn-warning btn-sm" onClick={() => transferOwnership(s.id)}>
                          Transfer
                        </button>
                      </div>
                    </div>

                    {s.co_organizers?.length > 0 && (
                      <div className="actions-row">
                        <span className="muted">Co-organizers:</span>
                        {s.co_organizers.map((u) => (
                          <span key={u.id} className="badge badge-indigo" style={{ gap: '0.35rem' }}>
                            {u.full_name} (#{u.id})
                            <button
                              type="button"
                              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0 }}
                              onClick={() => revokeCoOrganizer(s.id, u.id)}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="form-row" style={{ alignItems: 'flex-end' }}>
                      <div className="form-group">
                        <label>Attach Past Event ID</label>
                        <input
                          type="number"
                          min="1"
                          placeholder="Event ID"
                          value={attachInputs[s.id]?.event_id || ''}
                          onChange={(e) =>
                            setAttachInputs((p) => ({ ...p, [s.id]: { ...p[s.id], event_id: e.target.value } }))
                          }
                        />
                      </div>
                      <div className="form-group">
                        <label>Edition Label</label>
                        <input
                          placeholder="e.g. 2025 Edition"
                          value={attachInputs[s.id]?.edition_label || ''}
                          onChange={(e) =>
                            setAttachInputs((p) => ({ ...p, [s.id]: { ...p[s.id], edition_label: e.target.value } }))
                          }
                        />
                      </div>
                      <div>
                        <button className="btn btn-secondary btn-sm" onClick={() => attachEvent(s.id)}>
                          Attach Event
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Series Assigned to Me ({assignedToMe.length})</h3>
            {assignedToMe.length === 0 ? (
              <p className="muted">No active single-event co-organizer passes assigned to you.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {assignedToMe.map((s) => (
                  <div key={s.id} className="session-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{s.name}</strong>
                      <div className="actions-row">
                        <span className="badge badge-indigo">Single-Event Pass</span>
                        <StatusBadge status={s.status} />
                      </div>
                    </div>
                    <div className="muted">
                      Owner: {s.owner?.full_name} ({s.owner?.email}) • Editions: {s.events_count ?? 0}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
