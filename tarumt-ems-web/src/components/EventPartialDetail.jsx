/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { Modal } from 'react-bootstrap'
import StatusBadge from './StatusBadge'
import { formatDate, formatTime } from '../lib/format'

// Read-only summary of an event for the planning calendar. It shows what someone
// planning around the event needs (when, what, who, status) and leaves management
// actions to the full organizer page.
export default function EventPartialDetail({ event, sessions, onClose }) {
  const ordered = [...(sessions ?? [])].sort((a, b) => a.start_datetime.localeCompare(b.start_datetime))
  const first = ordered[0]

  return (
    <Modal show onHide={onClose} centered aria-labelledby="event-partial-detail-title">
      <Modal.Header closeButton>
        <Modal.Title id="event-partial-detail-title" as="h2" className="h5 mb-0">{event.title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <dl className="fact-list compact mb-3">
          <div><dt>Status</dt><dd><StatusBadge status={event.status} /></dd></div>
          {event.category?.name && <div><dt>Category</dt><dd>{event.category.name}</dd></div>}
          {event.series?.name && <div><dt>Series</dt><dd>{event.series.name}{event.edition_label ? ` · ${event.edition_label}` : ''}</dd></div>}
          <div><dt>Organizer</dt><dd>{event.organizer?.full_name ?? '—'}</dd></div>
          {first && <div><dt>Date</dt><dd>{formatDate(first.start_datetime)}</dd></div>}
        </dl>

        {ordered.length > 0 && (
          <>
            <h3 className="h6">Sessions</h3>
            <ul className="mb-0 ps-3 small">
              {ordered.map((session) => (
                <li key={session.id}>
                  {formatTime(session.start_datetime)} – {formatTime(session.end_datetime)}
                  {session.session_title ? ` · ${session.session_title}` : ''}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="policy-note mt-3 mb-0 small">Registration, venue and staff details are on the organizer’s event page.</p>
      </Modal.Body>
    </Modal>
  )
}
