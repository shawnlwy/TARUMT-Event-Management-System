/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

// Status flow for event resource allocations.
// Mirrors app/States/ResourceAllocation/* on the API:
//   pending -> approved -> collected -> returned_pending -> returned
//                                    -> missing_pending  -> missing -> returned_pending (organizer finds items)
//   pending -> rejected,  pending/approved -> withdrawn (organizer)

export const ALLOCATION_STATUSES = {
  pending: {
    label: 'Awaiting approval',
    tone: 'warning',
    organizerNext: 'Waiting for the admin to approve this request.',
    adminNext: 'Approve (full or partial quantity) or reject the request.',
  },
  approved: {
    label: 'Approved',
    tone: 'success',
    organizerNext: 'Collect the items when you pick them up.',
    adminNext: 'Waiting for the organizer to collect the items.',
  },
  rejected: {
    label: 'Rejected',
    tone: 'danger',
    organizerNext: 'The admin declined this request.',
    adminNext: 'Closed.',
  },
  collected: {
    label: 'With organizer',
    tone: 'info',
    organizerNext: 'Submit the return after use, or report items that are missing.',
    adminNext: 'Waiting for the organizer to return the items.',
  },
  returned_pending: {
    label: 'Return submitted',
    tone: 'info',
    organizerNext: 'Waiting for the admin to confirm the returned quantity.',
    adminNext: 'Confirm the returned quantity (any shortfall becomes missing).',
  },
  missing_pending: {
    label: 'Missing reported',
    tone: 'warning',
    organizerNext: 'Waiting for the admin to confirm the missing items.',
    adminNext: 'Confirm the returned quantity or mark the items as missing.',
  },
  missing: {
    label: 'Missing',
    tone: 'danger',
    organizerNext: 'If you find the items, submit them as returned.',
    adminNext: 'Waiting for the organizer to return any items that are found.',
  },
  returned: {
    label: 'Returned',
    tone: 'success',
    organizerNext: 'Closed. All items were returned.',
    adminNext: 'Closed.',
  },
  withdrawn: {
    label: 'Withdrawn',
    tone: 'secondary',
    organizerNext: 'You withdrew this allocation.',
    adminNext: 'Closed (withdrawn by organizer).',
  },
}

// Allocations that hold stock right now (quantity approved, not yet closed).
export const BOOKED_STATUSES = ['approved', 'collected', 'returned_pending', 'missing_pending', 'missing']

export const STATUS_ORDER = Object.keys(ALLOCATION_STATUSES)

export function approvedQuantity(allocation) {
  return allocation.quantity_approved ?? allocation.quantity_requested
}

// For an allocation in `missing`: how many items are already back (recorded when the shortfall was confirmed).
// A new return replaces this total, so the organizer starts from it and raises it as items are found.
export function returnedSoFar(allocation) {
  return Math.max(0, Number(allocation.quantity_returned) || 0)
}

// Clamp a typed "returned" quantity into 0..approved.
export function clampReturned(allocation, value) {
  const approved = approvedQuantity(allocation)
  const number = Math.floor(Number(value))
  if (!Number.isFinite(number)) return approved
  return Math.max(0, Math.min(approved, number))
}

// Actions an organizer may take on an allocation, per API state.
// Collecting items is recorded by the admin only, so it is not offered here.
export function organizerActions(allocation) {
  switch (allocation.status) {
    case 'approved':
      return ['withdraw']
    case 'collected':
      return ['return', 'missing']
    case 'missing':
      return ['return']
    default:
      return []
  }
}

// Actions an admin may take on an allocation, per API state.
// Returns are recorded in one step: the admin enters how many came back and the
// rest is missing. Using the returned endpoint from any of these states avoids
// the intermediate missing_pending step that a separate "mark missing" needed.
export function adminActions(allocation) {
  switch (allocation.status) {
    case 'pending':
      return ['approve', 'reject']
    case 'approved':
      return ['collect']
    case 'collected':
    case 'returned_pending':
    case 'missing_pending':
      return ['record']
    default:
      return []
  }
}

// The returned quantity the admin should start from: the organizer's report when
// there is one, otherwise everything that was approved.
export function reportedReturned(allocation) {
  if (['returned_pending', 'missing_pending'].includes(allocation.status) && allocation.quantity_returned != null) {
    return allocation.quantity_returned
  }
  return approvedQuantity(allocation)
}

// Plain-language summary of what the organizer told the admin, or null if nothing yet.
export function organizerReport(allocation) {
  if (allocation.status === 'collected') return 'The organizer has not reported a return yet.'
  if (!['returned_pending', 'missing_pending'].includes(allocation.status)) return null
  return `Organizer reported ${allocation.quantity_returned ?? 0} returned and ${allocation.quantity_missing ?? 0} missing.`
}
