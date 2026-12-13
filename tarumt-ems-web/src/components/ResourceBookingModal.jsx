import { useCallback, useEffect, useMemo, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'
import {
  ALLOCATION_STATUSES,
  approvedQuantity,
  clampReturned,
  organizerActions,
} from '../lib/resourceAllocationFlow'
import ResourceStatusBadge from './ResourceStatusBadge'
import '../styles/resource-flow.css'

// The API only accepts new requests and changes for approved or published events.
const REQUEST_EDITABLE_STATUSES = ['approved', 'published']
const ACTION_LABELS = {
  collect: 'Collect',
  return: { collected: 'Submit return', missing: 'Return found' },
  missing: 'Report missing',
  withdraw: 'Withdraw',
}

export default function ResourceBookingModal({ event, onClose, onUpdated, notify }) {
  const { confirm } = useUi()
  const [catalog, setCatalog] = useState([])
  const [allocations, setAllocations] = useState([])
  const [pendingItems, setPendingItems] = useState([])
  const [returnInputs, setReturnInputs] = useState({})
  const [withdrawForm, setWithdrawForm] = useState({ id: null, reason: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  const canEditRequests = REQUEST_EDITABLE_STATUSES.includes(event.status)

  const load = useCallback(async () => {
    try {
      const [catalogRes, eventRes] = await Promise.all([
        api.get('/resources', { params: { event_id: event.id } }),
        api.get(`/events/${event.id}`),
      ])
      const loaded = eventRes.data.event?.resource_allocations ?? []
      setCatalog(catalogRes.data.data ?? [])
      setAllocations(loaded)
      setPendingItems(
        loaded
          .filter((a) => a.status === 'pending')
          .map((a) => ({ resource_id: String(a.resource_id), quantity_requested: a.quantity_requested })),
      )
      const inputs = {}
      loaded.forEach((a) => {
        if (a.status === 'collected' || a.status === 'missing') inputs[a.id] = approvedQuantity(a)
      })
      setReturnInputs(inputs)
      setError('')
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load resource bookings.'))
    } finally {
      setLoading(false)
    }
  }, [event.id])

  useEffect(() => {
    load()
  }, [load])

  const committed = useMemo(() => allocations.filter((a) => a.status !== 'pending'), [allocations])
  const counts = useMemo(() => {
    const count = (...statuses) => allocations.filter((a) => statuses.includes(a.status)).length
    return {
      pending: count('pending'),
      ready: count('approved'),
      withOrganizer: count('collected', 'missing'),
      awaitingAdmin: count('returned_pending', 'missing_pending'),
    }
  }, [allocations])

  // Options for a request row. Keeps the current value selectable even if it is no longer in the catalog.
  const optionsFor = (resourceId) => {
    const options = catalog.map((resource) => ({
      id: String(resource.id),
      label: `${resource.name} (${resource.available_quantity ?? resource.total_quantity} available)`,
    }))
    if (!options.some((option) => option.id === resourceId)) {
      const name = allocations.find((a) => String(a.resource_id) === resourceId)?.resource?.name ?? `Resource #${resourceId}`
      options.push({ id: resourceId, label: `${name} (currently unavailable)` })
    }
    return options
  }

  const updateRequest = (index, patch) => {
    setPendingItems((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const addRequestRow = () => {
    const used = new Set(pendingItems.map((item) => item.resource_id))
    const next = catalog.find((resource) => !used.has(String(resource.id)))
    if (!next) return
    setPendingItems((items) => [...items, { resource_id: String(next.id), quantity_requested: 1 }])
  }

  const saveRequests = async () => {
    setError('')
    const ids = pendingItems.map((item) => item.resource_id)
    if (new Set(ids).size !== ids.length) {
      setError('Each resource can only be requested once. Combine the quantities into one row.')
      return
    }
    if (pendingItems.some((item) => !Number.isInteger(Number(item.quantity_requested)) || Number(item.quantity_requested) < 1)) {
      setError('Every requested quantity must be a whole number of at least 1.')
      return
    }
    setSaving(true)
    try {
      await api.put(`/events/${event.id}/resources`, {
        resources: pendingItems.map((item) => ({
          resource_id: Number(item.resource_id),
          quantity_requested: Number(item.quantity_requested),
        })),
      })
      notify?.('Resource requests saved.')
      await load()
      onUpdated?.()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save resource requests.'))
    } finally {
      setSaving(false)
    }
  }

  const runAction = async (allocation, request, message) => {
    setBusyId(allocation.id)
    setError('')
    try {
      await request()
      notify?.(message)
      await load()
      onUpdated?.()
    } catch (err) {
      setError(getErrorMessage(err, 'Action failed. Please try again.'))
    } finally {
      setBusyId(null)
    }
  }

  const collect = (allocation) =>
    runAction(allocation, () => api.patch(`/resource-allocations/${allocation.id}/collect`), 'Marked as collected.')

  const submitReturn = (allocation) => {
    const returned = clampReturned(allocation, returnInputs[allocation.id] ?? approvedQuantity(allocation))
    const approved = approvedQuantity(allocation)
    const message = returned === approved
      ? 'Return submitted for admin confirmation.'
      : `Return submitted: ${returned} returned, ${approved - returned} missing. Awaiting admin confirmation.`
    return runAction(
      allocation,
      () => api.patch(`/resource-allocations/${allocation.id}/return`, { quantity_returned: returned }),
      message,
    )
  }

  const reportMissing = async (allocation) => {
    const approved = approvedQuantity(allocation)
    const returned = clampReturned(allocation, returnInputs[allocation.id] ?? approved)
    const missing = approved - returned
    if (missing < 1) return
    const accepted = await confirm({
      title: 'Report missing items',
      message: `Report ${missing} missing ${allocation.resource?.name ?? 'item(s)'}? The admin will confirm this.`,
      confirmLabel: 'Report Missing',
      danger: true,
    })
    if (!accepted) return
    runAction(
      allocation,
      () => api.patch(`/resource-allocations/${allocation.id}/missing`, { quantity_missing: missing }),
      'Reported missing. Awaiting admin confirmation.',
    )
  }

  const submitWithdraw = async (allocation) => {
    const reason = withdrawForm.reason.trim()
    if (reason.length < 3) {
      setError('Please give a reason of at least 3 characters.')
      return
    }
    await runAction(
      allocation,
      () => api.patch(`/resource-allocations/${allocation.id}/withdraw`, { reason }),
      'Allocation withdrawn.',
    )
    setWithdrawForm({ id: null, reason: '' })
  }

  const renderActions = (allocation) => {
    const actions = organizerActions(allocation)
    if (!actions.length) return <span className="muted">—</span>
    const busy = busyId === allocation.id
    return (
      <div className="resource-action-stack">
        {actions.map((action) => {
          if (action === 'collect') {
            return <button key={action} className="btn btn-primary btn-sm" disabled={busy} onClick={() => collect(allocation)}>{ACTION_LABELS.collect}</button>
          }
          if (action === 'return') {
            const label = ACTION_LABELS.return[allocation.status]
            return <button key={action} className="btn btn-success btn-sm" disabled={busy} onClick={() => submitReturn(allocation)}>{label}</button>
          }
          if (action === 'missing') {
            const missing = approvedQuantity(allocation) - clampReturned(allocation, returnInputs[allocation.id] ?? approvedQuantity(allocation))
            return <button key={action} className="btn btn-danger btn-sm" disabled={busy || missing < 1} onClick={() => reportMissing(allocation)}>{ACTION_LABELS.missing}</button>
          }
          if (action === 'withdraw') {
            return <button key={action} className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setWithdrawForm({ id: allocation.id, reason: '' })}>{ACTION_LABELS.withdraw}</button>
          }
          return null
        })}
      </div>
    )
  }

  const renderReturnCell = (allocation) => {
    const approved = approvedQuantity(allocation)
    const returnable = allocation.status === 'collected' || allocation.status === 'missing'
    if (returnable) {
      const returned = clampReturned(allocation, returnInputs[allocation.id] ?? approved)
      return (
        <div>
          <div className="resource-inline-row">
            <input
              type="number"
              min="0"
              max={approved}
              aria-label={`Items returned for ${allocation.resource?.name ?? 'resource'}`}
              value={returned}
              onChange={(e) => setReturnInputs((inputs) => ({ ...inputs, [allocation.id]: e.target.value }))}
              onBlur={(e) => setReturnInputs((inputs) => ({ ...inputs, [allocation.id]: clampReturned(allocation, e.target.value) }))}
            />
            <span className="muted">of {approved}</span>
          </div>
          <span className="muted resource-hint">Missing: <strong>{approved - returned}</strong></span>
        </div>
      )
    }
    if (allocation.quantity_returned > 0 || allocation.quantity_missing > 0) {
      return <span className="muted">Returned {allocation.quantity_returned} · Missing {allocation.quantity_missing}</span>
    }
    return <span className="muted">—</span>
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" role="dialog" aria-modal="true" aria-label="Resource bookings" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Resource Bookings — {event.title}</h3>
            <div className="muted">Stock is checked across the event&apos;s setup-to-teardown window.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {loading ? (
            <div className="empty-state">Loading resource bookings…</div>
          ) : (
            <>
              <div className="resource-summary" aria-label="Booking summary">
                <span className="resource-summary-chip">Awaiting approval<strong>{counts.pending}</strong></span>
                <span className="resource-summary-chip">Ready to collect<strong>{counts.ready}</strong></span>
                <span className="resource-summary-chip">With you<strong>{counts.withOrganizer}</strong></span>
                <span className="resource-summary-chip">Waiting for admin<strong>{counts.awaitingAdmin}</strong></span>
              </div>

              <section className="resource-section" aria-label="Request resources">
                <div className="resource-inline-row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <h4 className="resource-section-title">Request resources</h4>
                  {canEditRequests && (
                    <button className="btn btn-secondary btn-sm" onClick={addRequestRow} disabled={saving || !catalog.length}>
                      + Add resource
                    </button>
                  )}
                </div>

                {!canEditRequests ? (
                  <p className="muted resource-empty">
                    Resources can be requested once the event is approved and published.
                  </p>
                ) : (
                  <>
                    {pendingItems.length === 0 ? (
                      <p className="muted resource-empty">No pending requests. Add a resource to request it from the admin.</p>
                    ) : pendingItems.map((item, index) => {
                      const selected = catalog.find((resource) => String(resource.id) === item.resource_id)
                      const available = selected?.available_quantity ?? selected?.total_quantity
                      const overAvailable = available !== undefined && Number(item.quantity_requested) > available
                      return (
                        <div key={index} className="form-row resource-request-row">
                          <div className="form-group">
                            <label htmlFor={`resource-request-${index}`}>Resource</label>
                            <select
                              id={`resource-request-${index}`}
                              value={item.resource_id}
                              onChange={(e) => updateRequest(index, { resource_id: e.target.value })}
                            >
                              {optionsFor(item.resource_id).map((option) => (
                                <option key={option.id} value={option.id}>{option.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="form-group qty">
                            <label htmlFor={`resource-qty-${index}`}>Quantity</label>
                            <input
                              id={`resource-qty-${index}`}
                              type="number"
                              min="1"
                              step="1"
                              value={item.quantity_requested}
                              onChange={(e) => updateRequest(index, { quantity_requested: e.target.value })}
                            />
                            {overAvailable && (
                              <span className="resource-hint warn">Only {available} available in this window.</span>
                            )}
                          </div>
                          <div>
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => setPendingItems((items) => items.filter((_, i) => i !== index))}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      )
                    })}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                      <button className="btn btn-primary btn-sm" onClick={saveRequests} disabled={saving}>
                        {saving ? 'Saving…' : 'Save requests'}
                      </button>
                    </div>
                  </>
                )}
              </section>

              <section className="resource-section" aria-label="Booked resources">
                <h4 className="resource-section-title">Booked resources &amp; returns</h4>
                {committed.length === 0 ? (
                  <p className="muted resource-empty">No approved or reviewed resources yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Resource</th>
                          <th scope="col">Window</th>
                          <th scope="col">Approved</th>
                          <th scope="col">Status &amp; next step</th>
                          <th scope="col">Returns</th>
                          <th scope="col">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {committed.map((allocation) => {
                          const nextStep = ALLOCATION_STATUSES[allocation.status]?.organizerNext
                          return (
                            <tr key={allocation.id}>
                              <td><strong>{allocation.resource?.name ?? `Resource #${allocation.resource_id}`}</strong></td>
                              <td className="muted">
                                {formatDateTime(allocation.start_datetime)} → {formatDateTime(allocation.end_datetime)}
                              </td>
                              <td>
                                {approvedQuantity(allocation)}
                                <span className="muted resource-hint"> of {allocation.quantity_requested} requested</span>
                              </td>
                              <td>
                                <ResourceStatusBadge status={allocation.status} />
                                <span className="muted resource-next-step">{nextStep}</span>
                                {allocation.status === 'withdrawn' && allocation.withdraw_reason && (
                                  <span className="muted resource-hint">Reason: {allocation.withdraw_reason}</span>
                                )}
                              </td>
                              <td>{renderReturnCell(allocation)}</td>
                              <td>
                                {withdrawForm.id === allocation.id ? (
                                  <div className="resource-action-stack">
                                    <input
                                      type="text"
                                      aria-label="Withdrawal reason"
                                      placeholder="Reason (required)"
                                      maxLength={500}
                                      value={withdrawForm.reason}
                                      onChange={(e) => setWithdrawForm((form) => ({ ...form, reason: e.target.value }))}
                                    />
                                    <div className="resource-inline-row">
                                      <button className="btn btn-danger btn-sm" disabled={busyId === allocation.id} onClick={() => submitWithdraw(allocation)}>
                                        Confirm withdraw
                                      </button>
                                      <button className="btn btn-ghost btn-sm" onClick={() => setWithdrawForm({ id: null, reason: '' })}>
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : renderActions(allocation)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
