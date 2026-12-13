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
  cancelled: { bg: 'danger', label: 'Cancelled', icon: 'bi-x-circle' },
}

export default function StatusBadge({ status, position }) {
  const v = VARIANTS[status] ?? { bg: 'secondary', label: status?.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()), icon: 'bi-question-circle' }

  return (
    <Badge bg={v.bg} pill>
      <i className={`bi ${v.icon} me-1`} />
      {v.label}
      {status === 'waitlisted' && position ? ` · #${position}` : ''}
    </Badge>
  )
}
