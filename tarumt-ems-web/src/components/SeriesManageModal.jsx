/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useState } from 'react'
import { Button, Modal } from 'react-bootstrap'
import api, { getErrorMessage } from '../api/client'
import { useAuth } from '../context/useAuth'
import { useUi } from '../context/useUi'
import SearchPicker from './SearchPicker'

const searchOrganizers = (term) =>
  api.get('/series/organizer-search', { params: { q: term } }).then(({ data }) => data.data ?? [])

// Organizer's own events that are not yet in any series, for attaching a past event.
const searchOwnStandaloneEvents = (term, userId) =>
  api.get('/my-events', { params: { per_page: 500 } }).then(({ data }) => {
    const needle = term.toLowerCase()
    return (data.data ?? []).filter((event) =>
      !event.series_id && event.organizer_id === userId && (event.title ?? '').toLowerCase().includes(needle))
  })

const personLabel = (person) => person.full_name
const personDetail = (person) => [person.university_id, person.email].filter(Boolean).join(' · ')

function Chosen({ label, onClear }) {
  return (
    <div className="d-flex justify-content-between align-items-center border rounded px-2 py-1 mt-2">
      <span><strong>{label}</strong></span>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onClear} aria-label="Clear selection">✕</button>
    </div>
  )
}

// Series owner tools: attach a past event, grant or revoke co-organizer access,
// and hand ownership to another organizer. People and events are found by search.
export default function SeriesManageModal({ series, onClose, onChanged, notify }) {
  const { confirm } = useUi()
  const { user } = useAuth()
  const [grantTarget, setGrantTarget] = useState(null)
  const [transferTarget, setTransferTarget] = useState(null)
  const [attachTarget, setAttachTarget] = useState(null)
  const [attachEdition, setAttachEdition] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action, success) {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      await action()
      notify?.(success)
      await onChanged()
      return true
    } catch (err) {
      setError(getErrorMessage(err, 'Could not update this series.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function grant() {
    if (!grantTarget) return
    if (await run(() => api.post(`/series/${series.id}/co-organizers`, { user_id: grantTarget.id }), 'Co-organizer access granted.')) {
      setGrantTarget(null)
    }
  }

  function revoke(person) {
    confirm({
      title: 'Revoke co-organizer access',
      message: `Remove ${person.full_name} from ${series.name}?`,
      confirmLabel: 'Revoke access',
      danger: true,
    }).then((accepted) => {
      if (accepted) run(() => api.delete(`/series/${series.id}/co-organizers/${person.id}`), 'Co-organizer access revoked.')
    })
  }

  async function transfer() {
    if (!transferTarget) return
    const accepted = await confirm({
      title: 'Transfer series ownership',
      message: `Hand ${series.name} to ${transferTarget.full_name}? You will no longer be able to manage it.`,
      confirmLabel: 'Transfer ownership',
      danger: true,
    })
    if (accepted) await run(() => api.patch(`/series/${series.id}/transfer`, { new_owner_id: transferTarget.id }), 'Series ownership transferred.')
  }

  async function attach() {
    if (!attachTarget) return
    const edition = attachEdition.trim() || null
    if (await run(
      () => api.post(`/series/${series.id}/attach-event`, { event_id: attachTarget.id, edition_label: edition }),
      'Past event attached to the series.',
    )) {
      setAttachTarget(null)
      setAttachEdition('')
    }
  }

  const approved = series.status === 'approved'

  return (
    <Modal show onHide={onClose} centered size="lg" aria-labelledby="series-manage-title">
      <Modal.Header closeButton>
        <Modal.Title id="series-manage-title" as="h2" className="h5 mb-0">Manage {series.name}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {!approved && (
          <p className="policy-note small">This series is {series.status}. Access and editions can change once it is approved.</p>
        )}

        <section className="mb-4" aria-labelledby="co-org-heading">
          <h3 className="h6" id="co-org-heading">Co-organizers</h3>
          {series.co_organizers?.length ? (
            <ul className="list-unstyled mb-3">
              {series.co_organizers.map((person) => (
                <li key={person.id} className="d-flex justify-content-between align-items-center mb-1">
                  <span>{person.full_name} <small className="muted">{person.email}</small></span>
                  <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => revoke(person)}>Revoke</Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small mb-3">No co-organizers yet.</p>
          )}
          <SearchPicker
            id="grant-search"
            label="Find an organizer to grant access"
            placeholder="Name, university ID or email"
            search={searchOrganizers}
            optionLabel={personLabel}
            optionDetail={personDetail}
            onPick={setGrantTarget}
            emptyText="No active organizers match."
          />
          {grantTarget && (
            <>
              <Chosen label={grantTarget.full_name} onClear={() => setGrantTarget(null)} />
              <Button className="mt-2" disabled={busy || !approved} onClick={grant}>Grant co-organizer access</Button>
            </>
          )}
        </section>

        <section className="mb-4" aria-labelledby="attach-heading">
          <h3 className="h6" id="attach-heading">Add a past event</h3>
          <p className="muted small">Attach one of your events that is not in a series yet.</p>
          <SearchPicker
            id="attach-search"
            label="Find your event"
            placeholder="Event title"
            search={(term) => searchOwnStandaloneEvents(term, user?.id)}
            optionLabel={(event) => event.title || 'Untitled Draft'}
            optionDetail={(event) => event.status.replaceAll('_', ' ')}
            onPick={setAttachTarget}
            emptyText="No standalone events match."
          />
          {attachTarget && (
            <>
              <Chosen label={attachTarget.title || 'Untitled Draft'} onClear={() => setAttachTarget(null)} />
              <div className="mt-2">
                <label htmlFor="attach-edition" className="small fw-semibold d-block mb-1">Edition label (optional)</label>
                <input id="attach-edition" className="form-control" maxLength={50} value={attachEdition}
                  onChange={(e) => setAttachEdition(e.target.value)} placeholder="e.g. Vol. 1 / 2026" />
              </div>
              <Button className="mt-2" disabled={busy || !approved} onClick={attach}>Attach to series</Button>
            </>
          )}
        </section>

        <section aria-labelledby="transfer-heading">
          <h3 className="h6" id="transfer-heading">Transfer ownership</h3>
          <p className="muted small">The new owner takes over this series. You will lose management rights.</p>
          <SearchPicker
            id="transfer-search"
            label="Find the new owner"
            placeholder="Name, university ID or email"
            search={searchOrganizers}
            optionLabel={personLabel}
            optionDetail={personDetail}
            onPick={setTransferTarget}
            emptyText="No active organizers match."
          />
          {transferTarget && (
            <>
              <Chosen label={transferTarget.full_name} onClear={() => setTransferTarget(null)} />
              <Button className="mt-2" variant="outline-danger" disabled={busy} onClick={transfer}>Transfer ownership</Button>
            </>
          )}
        </section>
      </Modal.Body>
    </Modal>
  )
}
