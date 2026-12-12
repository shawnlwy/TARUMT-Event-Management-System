/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  "Attended" stamp shown on a checked-in ticket.
 */

/**
 * The one stamp motif in the app — reserved for "attended", the single
 * moment this whole module exists to record. Everything else (registration
 * status, categories, etc.) stays a plain badge so this one stays legible.
 */
export default function AttendanceStamp({ label, attended }) {
  return (
    <span className={`stamp ${attended ? '' : 'pending'}`}>
      <i className={`bi ${attended ? 'bi-check-lg' : 'bi-clock'}`} />
      {label}
    </span>
  )
}
