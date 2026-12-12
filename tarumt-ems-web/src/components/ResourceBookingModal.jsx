import { useCallback, useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import StatusBadge from './StatusBadge'

export default function ResourceBookingModal({ event, onClose, onUpdated, notify }) {
  const [catalog, setCatalog] = useState([])
  const [allocations, setAllocations] = useState(event.resource_allocations || [])
  const [pendingItems, setPendingItems] = useState([])
  const [returnInputs, setReturnInputs] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const applyLoadedData = (resList, evRes) => {
    setCatalog(resList.data.data || [])
    const allocs = evRes.data.event?.resource_allocations || []
    setAllocations(allocs)
    setPendingItems(
      allocs
        .filter((a) => a.status === 'pending')
        .map((a) => ({
          resource_id: String(a.resource_id),
          quantity_requested: a.quantity_requested,
        }))
    )

    const initReturns = {}
    allocs.forEach((a) => {
      if (a.status === 'collected' || a.status === 'missing') {
        const appr = a.quantity_approved ?? a.quantity_requested
        initReturns[a.id] = appr
      }
    })
    setReturnInputs(initReturns)
  }

  const loadData = useCallback(async () => {
    try {
      const [resList, evRes] = await Promise.all([
        api.get('/resources', { params: { event_id: event.id } }),
        api.get(`/events/${event.id}`),
      ])
      applyLoadedData(resList, evRes)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load resources.'))
    } finally {
      setLoading(false)
    }
  }, [event.id])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/resources', { params: { event_id: event.id } }),
      api.get(`/events/${event.id}`),
    ])
      .then(([resList, evRes]) => {
        if (active) applyLoadedData(resList, evRes)
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Failed to load resources.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [event.id])

  const addPendingRow = () => {
    if (!catalog.length) return
    setPendingItems((prev) => [...prev, { resource_id: String(catalog[0].id), quantity_requested: 1 }])
  }

  const savePendingRequests = async () => {
    setError('')
    setSaving(true)
    try {
      await api.put(`/events/${event.id}/resources`, {
        resources: pendingItems.map((item) => ({
          resource_id: Number(item.resource_id),
          quantity_requested: Number(item.quantity_requested),
        })),
      })
      notify('Pending resource requests saved.')
      await loadData()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to sync resource requests.'))
    } finally {
      setSaving(false)
    }
  }

  const collectAllocation = async (alloc) => {
    setError('')
    try {
      await api.patch(`/resource-allocations/${alloc.id}/collect`)
      notify('Resource marked as collected.')
      await loadData()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to mark as collected.'))
    }
  }

  const handleReturnChange = (alloc, val) => {
    const appr = alloc.quantity_approved ?? alloc.quantity_requested
    const num = Math.max(0, Math.min(appr, Number(val) || 0))
    setReturnInputs((prev) => ({
      ...prev,
      [alloc.id]: num,
    }))
  }

  const submitReturn = async (alloc) => {
    setError('')
    const appr = alloc.quantity_approved ?? alloc.quantity_requested
    const returned = returnInputs[alloc.id] ?? appr
    try {
      if (returned === 0 && alloc.status === 'collected') {
        await api.patch(`/resource-allocations/${alloc.id}/missing`, {
          quantity_missing: appr,
        })
        notify('Reported all missing — awaiting admin confirmation.')
      } else {
        await api.patch(`/resource-allocations/${alloc.id}/return`, {
          quantity_returned: returned,
        })
        notify('Return submitted for admin confirmation.')
      }
      await loadData()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to submit return.'))
    }
  }

  const markMissing = async (alloc) => {
    setError('')
    try {
      await api.patch(`/resource-allocations/${alloc.id}/missing`, {
        quantity_missing: alloc.quantity_approved ?? alloc.quantity_requested,
      })
      notify('Reported missing — awaiting admin confirmation.')
      await loadData()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to mark missing.'))
    }
  }

  const committedAllocations = allocations.filter((a) => a.status !== 'pending')

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Resource Booking &amp; Returns — {event.title}</h3>
            <div className="muted">Available stock is calculated across your event setup/teardown window.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          {loading ? (
            <div className="empty-state">Loading resources...</div>
          ) : (
            <>
              {event.status !== 'suspended' && (
              <div className="session-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Pending Resource Requests (Editable)</strong>
                  <button className="btn btn-secondary btn-sm" onClick={addPendingRow} disabled={!catalog.length}>
                    + Add Resource
                  </button>
                </div>

                {pendingItems.length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>
                    No pending resource requests. Click "+ Add Resource" to request equipment.
                  </p>
                ) : (
                  pendingItems.map((item, idx) => (
                    <div key={idx} className="form-row" style={{ alignItems: 'flex-end' }}>
                      <div className="form-group">
                        <label>Resource</label>
                        <select
                          value={item.resource_id}
                          onChange={(e) =>
                            setPendingItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, resource_id: e.target.value } : r))
                            )
                          }
                        >
                          {catalog.map((res) => (
                            <option key={res.id} value={res.id}>
                              {res.name} (Available: {res.available_quantity ?? res.total_quantity})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Quantity Requested</label>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity_requested}
                          onChange={(e) =>
                            setPendingItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, quantity_requested: e.target.value } : r))
                            )
                          }
                        />
                      </div>
                      <div>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setPendingItems((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn btn-primary btn-sm" onClick={savePendingRequests} disabled={saving}>
                    {saving ? 'Saving...' : 'Save Pending Requests'}
                  </button>
                </div>
              </div>
              )}

              <div>
                <h4 style={{ margin: '0 0 0.5rem' }}>Reviewed Allocations &amp; Returns</h4>
                {committedAllocations.length === 0 ? (
                  <p className="muted">No reviewed allocations yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Resource</th>
                          <th>Window</th>
                          <th>Approved</th>
                          <th>Status</th>
                          <th>Return / Missing Qty</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {committedAllocations.map((a) => {
                          const appr = a.quantity_approved ?? a.quantity_requested
                          const canReturn = a.status === 'collected' || a.status === 'missing'
                          const retQty = returnInputs[a.id] ?? appr
                          const calcMissing = Math.max(0, appr - retQty)
                          return (
                            <tr key={a.id}>
                              <td>
                                <strong>{a.resource?.name}</strong>
                              </td>
                              <td className="muted">
                                {formatDateTime(a.start_datetime)} → {formatDateTime(a.end_datetime)}
                              </td>
                              <td>{appr}</td>
                              <td>
                                <StatusBadge status={a.status} />
                                {(a.quantity_returned > 0 || a.quantity_missing > 0) && (
                                  <div className="muted">
                                    Ret: {a.quantity_returned} | Miss: {a.quantity_missing}
                                  </div>
                                )}
                              </td>
                              <td>
                                {canReturn ? (
                                  <div>
                                    <div className="actions-row">
                                      <input
                                        type="number"
                                        min="0"
                                        max={appr}
                                        style={{ width: 68 }}
                                        title="Quantity returning"
                                        value={retQty}
                                        onChange={(e) => handleReturnChange(a, e.target.value)}
                                      />
                                      <span className="muted">/ {appr}</span>
                                    </div>
                                    <div className="muted" style={{ fontSize: '0.76rem' }}>
                                      Auto missing: <strong>{calcMissing}</strong>
                                    </div>
                                  </div>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td>
                                <div className="actions-row">
                                  {a.status === 'approved' && (
                                    <button className="btn btn-primary btn-sm" onClick={() => collectAllocation(a)}>
                                      Collect
                                    </button>
                                  )}
                                  {canReturn && (
                                    <button className="btn btn-success btn-sm" onClick={() => submitReturn(a)}>
                                      {a.status === 'missing' ? 'Return Found' : 'Submit Return'}
                                    </button>
                                  )}
                                  {a.status === 'collected' && (
                                    <button className="btn btn-danger btn-sm" onClick={() => markMissing(a)}>
                                      Report Missing
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
