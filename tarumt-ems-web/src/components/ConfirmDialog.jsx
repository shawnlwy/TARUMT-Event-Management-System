/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 *           2.5 Participant & Capacity Management
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Confirmation dialog for cancel/remove/undo actions.
 */

import { Alert, Button, Modal, Spinner } from 'react-bootstrap'

/**
 * Confirmation for anything that can't be undone or affects someone else:
 * says exactly what will happen, names the action on the button, and keeps
 * the dialog open with the reason if it fails — instead of the browser's
 * own confirm()/alert() boxes, which can't be styled, explained or read
 * consistently.
 */
export default function ConfirmDialog({
  show, title, children, confirmLabel, cancelLabel = 'Keep it', variant = 'danger', busy = false, error = null, onConfirm, onCancel,
}) {
  return (
    <Modal show={show} onHide={onCancel} centered>
      <Modal.Header closeButton><Modal.Title className="h6">{title}</Modal.Title></Modal.Header>
      <Modal.Body>
        {children}
        {error && <Alert variant="danger" className="small mt-3 mb-0">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-light" onClick={onCancel}>{cancelLabel}</Button>
        <Button variant={variant} className={variant === 'brand' ? 'btn-brand' : undefined} disabled={busy} onClick={onConfirm}>
          {busy ? <Spinner size="sm" animation="border" /> : confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
