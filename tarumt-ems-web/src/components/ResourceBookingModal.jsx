/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'
import {
  ALLOCATION_STATUSES,
  approvedQuantity,
  clampReturned,
  organizerActions,
  returnedSoFar,
} from '../lib/resourceAllocationFlow'
import ResourceStatusBadge from './ResourceStatusBadge'
import '../styles/resource-flow.css'

// The API only accepts new requests and changes for approved or published events.
const REQUEST_EDITABLE_STATUSES = ['approved', 'published']
const RETURN_LABELS = { collected: 'Submit return', missing: 'Return found' }

export default function ResourceBookingModal({ event, onClose, onUpdated, notify }) {
  const { confirm } = useUi()
  const [catalog, setCatalog] = useState([])
  const [allocations, setAllocations] = useState([])
  const [draft, setDraft] = useState([]) // new requests not yet sent
  const [returnInputs, setReturnInputs] = useState({})
  const [withdrawForm, setWithdrawForm] = useState({ id: null, reason: '' })
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const sendLock = useRef(false) // blocks repeat submits before React re-renders the disabled button

  const canRequest = REQUEST_EDITABLE_STATUSES.includes(event.status)

  const load = useCallback(async () => {
    try {
      const [catalogRes, eventRes] = await Promise.all([
        api.get('/resources', { params: { event_id: event.id } }),
        api.get(`/events/${event.id}`),
      ])
      const loaded = eventRes.data.event?.resource_allocations ?? []
      setCatalog(catalogRes.data.data ?? [])
      setAllocations(loaded)
      const inputs = {}
      loaded.forEach((a) => {
        if (a.status === 'collected') inputs[a.id] = approvedQuantity(a)
        // A missing allocation already has some items back: start from that total, not from "everything returned".
        if (a.status === 'missing') inputs[a.id] = returnedSoFar(a)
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

  const pending = useMemo(() => allocations.filter((a) => a.status === 'pending'), [allocations])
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

  // Resources the organizer can still add: not already pending and not already in the draft.
  const taken = new Set([...pending.map((a) => String(a.resource_id))])
  const addableCatalog = catalog.filter((resource) => !taken.has(String(resource.id)))
  const draftIds = draft.map((item) => item.resource_id)

  const addDraftRow = () => {
    const used = new Set([...taken, ...draftIds])
    const next = catalog.find((resource) => !used.has(String(resource.id)))
    if (!next) return
    setDraft((items) => [...items, { resource_id: String(next.id), quantity_requested: 1 }])
  }

  const updateDraft = (index, patch) => {
    setDraft((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const sendRequest = async () => {
    if (sendLock.current || sending) return
    setError('')
    if (!draft.length) return setError('Add at least one resource to request.')
    if (new Set(draftIds).size !== draftIds.length) {
      return setError('Each resource can only be requested once. Combine the quantities into one row.')
    }
    if (draft.some((item) => !Number.isInteger(Number(item.quantity_requested)) || Number(item.quantity_requested) < 1)) {
      return setError('Every quantity must be a whole number of at least 1.')
    }

    // Keep the existing pending requests, add the draft rows. The API replaces all pending rows on save.
    const resources = [
      ...pending.map((a) => ({ resource_id: a.resource_id, quantity_requested: a.quantity_requested })),
      ...draft.map((item) => ({ resource_id: Number(item.resource_id), quantity_requested: Number(item.quantity_requested) })),
    ]

    sendLock.current = true
    setSending(true)
    try {
      await api.put(`/events/${event.id}/resources`, { resources })
      setDraft([])
      notify?.(`Sent ${draft.length} resource request${draft.length > 1 ? 's' : ''} to the admin.`)
      await load()
      onUpdated?.()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send the request.'))
    } finally {
      sendLock.current = false
      setSending(false)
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

  // Where the return box starts: everything for a collected allocation, the items already back for a missing one.
  const startingReturned = (allocation) =>
    allocation.status === 'missing' ? returnedSoFar(allocation) : approvedQuantity(allocation)

  const submitReturn = (allocation) => {
    const approved = approvedQuantity(allocation)
    const returned = clampReturned(allocation, returnInputs[allocation.id] ?? startingReturned(allocation))
    if (allocation.status === 'missing' && returned <= returnedSoFar(allocation)) {
      return setError(`${returnedSoFar(allocation)} item(s) are already back. Enter the new total returned, which must be higher.`)
    }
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
      'Request withdrawn.',
    )
    setWithdrawForm({ id: null, reason: '' })
  }

  const renderWithdrawForm = (allocation) => (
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
        <button className="btn btn-ghost btn-sm" onClick={() => setWithdrawForm({ id: null, reason: '' })}>Cancel</button>
      </div>
    </div>
  )

  const renderReturnCell = (allocation) => {
    const approved = approvedQuantity(allocation)
    const returnable = allocation.status === 'collected' || allocation.status === 'missing'
    if (returnable) {
      const returned = clampReturned(allocation, returnInputs[allocation.id] ?? startingReturned(allocation))
      const alreadyBack = allocation.status === 'missing'
      return (
        <div>
          {alreadyBack && (
            <span className="muted resource-hint">
              Already returned: <strong>{returnedSoFar(allocation)}</strong> of {approved}. Enter the new <strong>total</strong> returned.
            </span>
          )}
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

  const renderBookedActions = (allocation) => {
    const actions = organizerActions(allocation)
    if (withdrawForm.id === allocation.id) return renderWithdrawForm(allocation)
    if (!actions.length) return <span className="muted">—</span>
    const busy = busyId === allocation.id
    return (
      <div className="resource-action-stack">
        {actions.includes('return') && (
          <button
            className="btn btn-success btn-sm"
            disabled={busy || (allocation.status === 'missing' && clampReturned(allocation, returnInputs[allocation.id] ?? startingReturned(allocation)) <= returnedSoFar(allocation))}
            onClick={() => submitReturn(allocation)}
          >
            {RETURN_LABELS[allocation.status]}
          </button>
        )}
        {actions.includes('missing') && (
          <button
            className="btn btn-danger btn-sm"
            disabled={busy || approvedQuantity(allocation) - clampReturned(allocation, returnInputs[allocation.id] ?? approvedQuantity(allocation)) < 1}
            onClick={() => reportMissing(allocation)}
          >
            Report missing
          </button>
        )}
        {actions.includes('withdraw') && (
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setWithdrawForm({ id: allocation.id, reason: '' })}>
            Withdraw
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="event-planning organizer-planning">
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

                <section className="resource-section" aria-label="New request">
                  <div className="resource-inline-row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <h4 className="resource-section-title">New request</h4>
                    {canRequest && (
                      <button className="btn btn-secondary btn-sm" onClick={addDraftRow}
                        disabled={sending || !addableCatalog.length || draft.length >= addableCatalog.length}>
                        + Add resource
                      </button>
                    )}
                  </div>

                  {!canRequest ? (
                    <p className="muted resource-empty">Resources can be requested once the event is approved and published.</p>
                  ) : draft.length === 0 ? (
                    <p className="muted resource-empty">
                      {addableCatalog.length ? 'Add the resources you need, then send the request to the admin.' : 'Every available resource is already requested.'}
                    </p>
                  ) : (
                    <>
                      {draft.map((item, index) => {
                        const others = new Set(draftIds.filter((_, i) => i !== index))
                        const options = catalog.filter((resource) => !taken.has(String(resource.id)) && (!others.has(String(resource.id))))
                        const selected = catalog.find((resource) => String(resource.id) === item.resource_id)
                        const available = selected?.available_quantity ?? selected?.total_quantity
                        const overAvailable = available !== undefined && Number(item.quantity_requested) > available
                        return (
                          <div key={index} className="form-row resource-request-row">
                            <div className="form-group">
                              <label htmlFor={`draft-resource-${index}`}>Resource</label>
                              <select id={`draft-resource-${index}`} value={item.resource_id} disabled={sending}
                                onChange={(e) => updateDraft(index, { resource_id: e.target.value })}>
                                {options.map((resource) => (
                                  <option key={resource.id} value={String(resource.id)}>
                                    {resource.name} ({resource.available_quantity ?? resource.total_quantity} available)
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="form-group qty">
                              <label htmlFor={`draft-qty-${index}`}>Quantity</label>
                              <input id={`draft-qty-${index}`} type="number" min="1" step="1" value={item.quantity_requested} disabled={sending}
                                onChange={(e) => updateDraft(index, { quantity_requested: e.target.value })} />
                              {overAvailable && <span className="resource-hint warn">Only {available} available in this window.</span>}
                            </div>
                            <div>
                              <button className="btn btn-ghost btn-sm" disabled={sending}
                                onClick={() => setDraft((items) => items.filter((_, i) => i !== index))}>Remove</button>
                            </div>
                          </div>
                        )
                      })}
                      <div className="resource-inline-row" style={{ justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                        <button className="btn btn-ghost btn-sm" disabled={sending} onClick={() => setDraft([])}>Clear</button>
                        <button className="btn btn-primary btn-sm" onClick={sendRequest} disabled={sending}>
                          {sending ? 'Sending…' : `Send request (${draft.length})`}
                        </button>
                      </div>
                    </>
                  )}
                </section>

                <section className="resource-section" aria-label="Awaiting approval">
                  <h4 className="resource-section-title">Awaiting approval</h4>
                  {pending.length === 0 ? (
                    <p className="muted resource-empty">No requests waiting for approval.</p>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">Resource</th>
                            <th scope="col">Window</th>
                            <th scope="col">Requested</th>
                            <th scope="col">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pending.map((allocation) => (
                            <tr key={allocation.id}>
                              <td><strong>{allocation.resource?.name ?? `Resource #${allocation.resource_id}`}</strong></td>
                              <td className="muted">{formatDateTime(allocation.start_datetime)} → {formatDateTime(allocation.end_datetime)}</td>
                              <td>{allocation.quantity_requested}</td>
                              <td>
                                {withdrawForm.id === allocation.id ? renderWithdrawForm(allocation) : (
                                  <button className="btn btn-ghost btn-sm" disabled={busyId === allocation.id}
                                    onClick={() => setWithdrawForm({ id: allocation.id, reason: '' })}>
                                    Withdraw
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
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
                          {committed.map((allocation) => (
                            <tr key={allocation.id}>
                              <td><strong>{allocation.resource?.name ?? `Resource #${allocation.resource_id}`}</strong></td>
                              <td className="muted">{formatDateTime(allocation.start_datetime)} → {formatDateTime(allocation.end_datetime)}</td>
                              <td>
                                {approvedQuantity(allocation)}
                                <span className="muted resource-hint"> of {allocation.quantity_requested} requested</span>
                              </td>
                              <td>
                                <ResourceStatusBadge status={allocation.status} />
                                <span className="muted resource-next-step">{ALLOCATION_STATUSES[allocation.status]?.organizerNext}</span>
                                {allocation.status === 'withdrawn' && allocation.withdraw_reason && (
                                  <span className="muted resource-hint">Reason: {allocation.withdraw_reason}</span>
                                )}
                              </td>
                              <td>{renderReturnCell(allocation)}</td>
                              <td>{renderBookedActions(allocation)}</td>
                            </tr>
                          ))}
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
    </div>
  )
}
