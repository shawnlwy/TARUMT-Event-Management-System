/**
 * Contributors: LIM WEI YANG
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): CHEE CHUUN MUN, WEE JUN ZE
 */

export function eventStatusNotice(event) {
  if (event.status === 'suspended') {
    return {
      title: 'Event Suspended by Admin',
      reason: event.suspension_reason?.trim() || 'The administrator did not provide a suspension reason.',
    }
  }

  if (event.status === 'cancelled') {
    const rejection = event.approvals?.find((approval) => approval.decision === 'rejected')
    if (rejection) {
      return {
        title: 'Proposal Rejected by Admin',
        reason: rejection.remarks?.trim() || event.cancellation_reason?.trim() || 'The administrator did not provide a rejection reason.',
      }
    }

    return {
      title: 'Event Cancelled',
      reason: event.cancellation_reason?.trim() || 'No cancellation reason was recorded.',
    }
  }

  if (event.status === 'revision_requested') {
    const revision = event.approvals?.filter((approval) => approval.decision === 'revision_requested')
      .reduce((latest, approval) => !latest || approval.id > latest.id ? approval : latest, null)
    return {
      title: 'Revision Requested by Admin',
      reason: revision?.remarks?.trim() || 'No revision remarks were recorded.',
    }
  }

  return null
}
