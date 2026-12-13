/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 * Purpose:  Badge for a registration status (confirmed, waiting, cancelled).
 */

import { Badge } from 'react-bootstrap'

const VARIANTS = {
  registered: { bg: 'success', label: 'Confirmed', icon: 'bi-check-circle' },
  waitlisted: { bg: 'warning', label: 'In the queue', icon: 'bi-hourglass-split' },
  approved: { bg: 'success', label: 'Approved', icon: 'bi-check-circle' },
  published: { bg: 'primary', label: 'Published', icon: 'bi-broadcast' },
  completed: { bg: 'success', label: 'Completed', icon: 'bi-check2-all' },
  pending: { bg: 'warning', label: 'Pending', icon: 'bi-hourglass-split' },
  pending_approval: { bg: 'warning', label: 'Pending Approval', icon: 'bi-hourglass-split' },
  rejected: { bg: 'danger', label: 'Rejected', icon: 'bi-x-circle' },
  revision_requested: { bg: 'warning', label: 'Revision Requested', icon: 'bi-pencil-square' },
  suspended: { bg: 'danger', label: 'Suspended', icon: 'bi-pause-circle' },
  draft: { bg: 'secondary', label: 'Draft', icon: 'bi-file-earmark' },
  cancelled: { bg: 'danger', label: 'Cancelled', icon: 'bi-x-circle' },
}

export default function StatusBadge({ status, position }) {
  const v = VARIANTS[status] ?? { bg: 'secondary', label: status?.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()), icon: 'bi-question-circle' }

  return (
    <Badge className="event-status-badge" bg={v.bg} text={v.bg === 'warning' ? 'dark' : undefined} pill>
      <i className={`bi ${v.icon} me-1`} aria-hidden="true" />
      {v.label}
      {status === 'waitlisted' && position ? ` · #${position}` : ''}
    </Badge>
  )
}
