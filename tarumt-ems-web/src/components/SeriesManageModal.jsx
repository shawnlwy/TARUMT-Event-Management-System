import { useState } from 'react'
import { Button, Form, Modal } from 'react-bootstrap'
import api, { getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'

// Series owner tools: grant or revoke co-organizer passes, and hand ownership to
// another organizer. The backend identifies people by user ID, so these take IDs.
export default function SeriesManageModal({ series, onClose, onChanged, notify }) {
  const { confirm } = useUi()
  const [grantId, setGrantId] = useState('')
  const [transferId, setTransferId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action, success) {
    if (busy) return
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

  async function grant(event) {
    event.preventDefault()
    const userId = Number(grantId)
    if (!userId) return
    if (await run(() => api.post(`/series/${series.id}/co-organizers`, { user_id: userId }), 'Co-organizer access granted.')) {
      setGrantId('')
    }
  }

  async function revoke(person) {
    const accepted = await confirm({
      title: 'Revoke co-organizer access',
      message: `Remove ${person.full_name} from ${series.name}?`,
      confirmLabel: 'Revoke access',
      danger: true,
    })
    if (accepted) run(() => api.delete(`/series/${series.id}/co-organizers/${person.id}`), 'Co-organizer access revoked.')
  }

  async function transfer(event) {
    event.preventDefault()
    const newOwner = Number(transferId)
    if (!newOwner) return
    const accepted = await confirm({
      title: 'Transfer series ownership',
      message: `Hand ${series.name} to organizer #${newOwner}? You will no longer be able to manage it.`,
      confirmLabel: 'Transfer ownership',
      danger: true,
    })
    if (accepted) await run(() => api.patch(`/series/${series.id}/transfer`, { new_owner_id: newOwner }), 'Series ownership transferred.')
  }

  return (
    <Modal show onHide={onClose} centered aria-labelledby="series-manage-title">
      <Modal.Header closeButton>
        <Modal.Title id="series-manage-title" as="h2" className="h5 mb-0">Manage {series.name}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {series.status !== 'approved' && (
          <p className="policy-note small">This series is {series.status}. Access can be changed once it is approved.</p>
        )}

        <h3 className="h6">Co-organizers</h3>
        {series.co_organizers?.length ? (
          <ul className="list-unstyled mb-3">
            {series.co_organizers.map((person) => (
              <li key={person.id} className="d-flex justify-content-between align-items-center mb-1">
                <span>{person.full_name} <small className="muted">#{person.id}</small></span>
                <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => revoke(person)}>Revoke</Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small mb-3">No co-organizers yet.</p>
        )}

        <Form onSubmit={grant} className="mb-4">
          <Form.Label htmlFor="grant-user-id" className="small">Grant co-organizer access (user ID)</Form.Label>
          <div className="d-flex gap-2">
            <Form.Control id="grant-user-id" type="number" min="1" value={grantId} onChange={(e) => setGrantId(e.target.value)} required />
            <Button type="submit" disabled={busy || series.status !== 'approved'}>Grant</Button>
          </div>
        </Form>

        <Form onSubmit={transfer}>
          <Form.Label htmlFor="transfer-user-id" className="small">Transfer ownership to (user ID)</Form.Label>
          <div className="d-flex gap-2">
            <Form.Control id="transfer-user-id" type="number" min="1" value={transferId} onChange={(e) => setTransferId(e.target.value)} required />
            <Button type="submit" variant="outline-danger" disabled={busy}>Transfer</Button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  )
}
