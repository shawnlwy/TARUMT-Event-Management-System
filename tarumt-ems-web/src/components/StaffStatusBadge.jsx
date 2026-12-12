/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Badge for an event staff application status.
 */

import { Badge } from 'react-bootstrap'

/** Where a staff member's application to help run an event stands. */
const VARIANTS = {
  pending: { bg: 'warning', label: 'Waiting for the organiser', icon: 'bi-hourglass-split' },
  approved: { bg: 'success', label: 'On the staff', icon: 'bi-person-badge' },
  rejected: { bg: 'danger', label: 'Not accepted', icon: 'bi-x-circle' },
  revoked: { bg: 'danger', label: 'Removed from staff', icon: 'bi-person-x' },
  withdrawn: { bg: 'secondary', label: 'Withdrawn', icon: 'bi-arrow-counterclockwise' },
}

export default function StaffStatusBadge({ status }) {
  const v = VARIANTS[status] ?? { bg: 'secondary', label: status, icon: 'bi-question-circle' }

  return (
    <Badge bg={v.bg} pill>
      <i className={`bi ${v.icon} me-1`} />
      {v.label}
    </Badge>
  )
}
