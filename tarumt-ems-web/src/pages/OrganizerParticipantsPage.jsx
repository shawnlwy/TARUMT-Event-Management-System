/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.5 Participant & Capacity Management
 *           2.6 QR Code Check-in
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Participants, seats, walk-ins, manual check-in, check-in log and staff applications.
 */

import { useEffect, useState } from 'react'
import { Alert, Button, Form, Modal, Spinner, Tab, Table, Tabs } from 'react-bootstrap'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import AttendanceStamp from '../components/AttendanceStamp'
import AppliedFilters from '../components/AppliedFilters'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import { downloadFile } from '../lib/download'
import { formatDateTime } from '../lib/format'
import StaffStatusBadge from '../components/StaffStatusBadge'
import LateBadge from '../components/LateBadge'
import { currentOrNextSession } from '../lib/sessions'
import { roleOf } from '../lib/roles'

export default function OrganizerParticipantsPage() {
  const { eventId } = useParams()
  // ?tab=staff — the "applications to review" badge on My events lands here.
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  // Three ways onto this page (the API enforces each):
  //  - the event's organizer: everything;
  //  - approved event staff: check people in, nothing else;
  //  - an admin: read everything, change nothing.
  const isAdmin = roleOf(user) === 'admin'
  const [isOrganizer, setIsOrganizer] = useState(false)
  // Module 2's "open to all" events take no registrations, so there are no
  // seats, walk-ins or tickets to check here.
  const [openToAll, setOpenToAll] = useState(false)
  const readOnly = !isOrganizer
  const isHelper = !isOrganizer && !isAdmin
  const canCheckIn = isOrganizer || isHelper
  const [staffApplications, setStaffApplications] = useState([])
  const [participants, setParticipants] = useState([])
  const [schedules, setSchedules] = useState([])
  const [checkInLog, setCheckInLog] = useState([])
  const [capacity, setCapacity] = useState(null)
  const [queueFrozen, setQueueFrozen] = useState(false)
  // Ended or cancelled: the list is the attendance record and stays as it is.
  const [listFinal, setListFinal] = useState(false)
  const [eventTitle, setEventTitle] = useState('')
  const [attendanceFilter, setAttendanceFilter] = useState('')
  const [feedback, setFeedback] = useState(null) // { variant, text } shown above the tabs
  const [removing, setRemoving] = useState(null) // registration awaiting confirmation
  const [removeError, setRemoveError] = useState(null)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [undoing, setUndoing] = useState(null) // attendance log awaiting confirmation
  const [undoReason, setUndoReason] = useState('')
  const [undoError, setUndoError] = useState(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const [activeScheduleId, setActiveScheduleId] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  function fetchAll() {
    return Promise.all([
      client.get(`/api/events/${eventId}/participants`),
      client.get(`/api/events/${eventId}/schedules`),
      client.get(`/api/events/${eventId}/attendance`),
      client.get(`/api/registration/events/${eventId}`),
    ]).then(([participantsRes, schedulesRes, attendanceRes, eventRes]) => {
      setIsOrganizer(!!eventRes.data.is_organizer)
      setOpenToAll(eventRes.data.requires_registration === false)
      setCapacity(eventRes.data.max_capacity ?? 0)
      setQueueFrozen(!!eventRes.data.queue_frozen)
      setListFinal(
        eventRes.data.status !== 'published'
          || (schedulesRes.data.length > 0 && schedulesRes.data.every((s) => new Date(s.end_datetime) < new Date())),
      )
      setEventTitle(eventRes.data.title)
      setParticipants(participantsRes.data)
      setSchedules(schedulesRes.data)
      setCheckInLog(attendanceRes.data)
      setActiveScheduleId((prev) => prev || String(currentOrNextSession(schedulesRes.data)?.id ?? ''))
      setError(null)
      // Staff applications: the organizer decides, an admin can look.
      if (eventRes.data.is_organizer || isAdmin) {
        return client.get(`/api/events/${eventId}/staff`).then((res) => setStaffApplications(res.data))
      }
    }).catch((err) =>
      setError(err.response?.status === 403 ? "You don't manage this event." : "Participants couldn't be loaded. Refresh to try again."),
    )
  }


  useEffect(() => {
    fetchAll().finally(() => setLoading(false))
    // fetchAll closes over eventId, already this effect's dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  async function manualCheckIn(registration) {
    // Real check-in desks serve one session at a time — this mirrors the QR
    // scanner page's "checking in for session X" selector instead of asking
    // the organizer to pick a session per click.
    if (schedules.length > 0 && !activeScheduleId) {
      setFeedback({ variant: 'warning', text: 'Choose which session you are checking people into first.' })
      return
    }

    setBusyId(registration.id)
    setFeedback(null)
    try {
      await client.post(`/api/events/${eventId}/check-in`, {
        method: 'manual',
        registration_id: registration.id,
        schedule_id: activeScheduleId || null,
      })
      await fetchAll()
      setFeedback({ variant: 'success', text: `${registration.user.full_name} checked in.` })
    } catch (err) {
      setFeedback({ variant: 'danger', text: err.response?.data?.message ?? `${registration.user.full_name} couldn't be checked in. Try again.` })
    } finally {
      setBusyId(null)
    }
  }

  // A real check-in desk needs to remove a no-show/duplicate/misconduct
  // registration without waiting on a global admin — the same endpoint and
  // waitlist hand-over as the attendee's own cancel, confirmed first.
  function askToRemove(registration) {
    setRemoveError(null)
    setRemoving(registration)
  }

  async function confirmRemove() {
    const registration = removing
    setBusyId(registration.id)
    setRemoveError(null)
    try {
      await client.delete(`/api/registrations/${registration.id}`)
      setRemoving(null)
      await fetchAll()
      setFeedback({ variant: 'success', text: `${registration.user.full_name} was removed and has been emailed.` })
    } catch (err) {
      setRemoveError(err.response?.data?.message ?? `${registration.user.full_name} couldn't be removed. Try again.`)
    } finally {
      setBusyId(null)
    }
  }

  async function exportRoster() {
    setExporting(true)
    try {
      await downloadFile(`/api/events/${eventId}/participants/export`, `roster-event-${eventId}.csv`)
    } catch {
      setFeedback({ variant: 'danger', text: "The roster couldn't be exported. Try again." })
    } finally {
      setExporting(false)
    }
  }

  async function confirmUndo() {
    setUndoBusy(true)
    setUndoError(null)
    try {
      await client.delete(`/api/events/${eventId}/attendance/${undoing.id}`, { data: { reason: undoReason || null } })
      const name = undoing.registration?.user?.full_name
      setUndoing(null)
      setUndoReason('')
      await fetchAll()
      setFeedback({ variant: 'success', text: `${name}'s check-in was undone. The change is recorded in the audit log.` })
    } catch (err) {
      setUndoError(err.response?.data?.message ?? "The check-in couldn't be undone. Try again.")
    } finally {
      setUndoBusy(false)
    }
  }

  const back = isAdmin
    ? { to: '/admin/events?tab=events', label: 'All Events' }
    : isHelper ? { to: '/staff/events', label: 'Staff Events' }
      : { to: '/organizer/events', label: 'My Events' }

  const backButton = <Button as={Link} to={back.to} variant="outline-light" size="sm">Back to {back.label}</Button>

  if (loading) return <PageLoading />
  if (error) {
    return (
      <>
        <PageHeader title="Participants" actions={backButton} />
        <Alert variant="danger">{error}</Alert>
      </>
    )
  }

  const needle = query.trim().toLowerCase()
  const matches = (p) =>
    !needle ||
    p.user.full_name.toLowerCase().includes(needle) ||
    p.user.university_id.toLowerCase().includes(needle)
  const visible = participants.filter(matches)

  const registered = visible
    .filter((p) => p.status === 'registered')
    .filter((p) => !attendanceFilter || (attendanceFilter === 'in' ? p.attendance_logs?.length > 0 : !p.attendance_logs?.length))
  const waitlisted = visible
    .filter((p) => p.status === 'waitlisted')
    .sort((a, b) => a.waitlist_position - b.waitlist_position)
  const cancelled = visible.filter((p) => p.status === 'cancelled')
  const scheduleTitleById = Object.fromEntries(schedules.map((s) => [s.id, s.session_title]))

  const chips = [
    needle && { key: 'q', label: `“${query.trim()}”`, onRemove: () => setQuery('') },
    attendanceFilter && { key: 'att', label: attendanceFilter === 'in' ? 'Checked in' : 'Not checked in', onRemove: () => setAttendanceFilter('') },
  ].filter(Boolean)
  const visibleLog = checkInLog.filter((l) => !needle || l.registration?.user?.full_name.toLowerCase().includes(needle) || l.registration?.user?.university_id.toLowerCase().includes(needle))

  return (
    <>
      <PageHeader
        title="Participants"
        subtitle={eventTitle}
        actions={<>
          {!readOnly && !openToAll && <Button size="sm" className="btn-brand" onClick={() => setWalkInOpen(true)}><i className="bi bi-person-plus me-1" /> Add Walk-In</Button>}
          {canCheckIn && !openToAll && <Button as={Link} to={`/events/${eventId}/check-in`} variant={isHelper ? undefined : 'outline-light'} className={isHelper ? 'btn-brand' : undefined} size="sm"><i className="bi bi-qr-code-scan me-1" /> QR Check-In</Button>}
          {!isHelper && (
            <Button variant="outline-light" size="sm" disabled={exporting} onClick={exportRoster}>
              {exporting ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-download me-1" /> Export Roster</>}
            </Button>
          )}
          {!isHelper && <Button as={Link} to={`/events/${eventId}/report`} variant="outline-light" size="sm"><i className="bi bi-bar-chart me-1" /> Attendance Report</Button>}
          {backButton}
        </>}
      />

      <ConfirmDialog
        show={!!removing}
        title={`Remove ${removing?.user.full_name ?? ''}?`}
        confirmLabel="Remove participant"
        busy={busyId === removing?.id}
        error={removeError}
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      >
        {removing && (removing.status === 'registered'
          ? queueFrozen
            ? <>The waiting list has closed (the event is within 24 hours), so their seat stays free for someone at the door. They'll be emailed. This can't be undone.</>
            : <>Their seat will go to the next person on the waiting list. They'll be emailed. This can't be undone.</>
          : <>They'll leave the waiting list and be emailed. This can't be undone.</>)}
      </ConfirmDialog>

      <ConfirmDialog
        show={!!undoing}
        title="Undo Check-In?"
        confirmLabel="Undo Check-In"
        busy={undoBusy}
        error={undoError}
        onConfirm={confirmUndo}
        onCancel={() => setUndoing(null)}
      >
        {undoing && (
          <>
            <p>
              {undoing.registration?.user?.full_name}'s check-in{undoing.schedule ? ` for ${undoing.schedule.session_title}` : ''} at{' '}
              {formatDateTime(undoing.checked_in_at)} will be removed. Use this only for a mistake, such as scanning the wrong person.
              The undo is recorded in the audit log.
            </p>
            <Form.Group controlId="undoReason">
              <Form.Label className="small">Reason <span className="text-secondary">(recorded in the audit log)</span></Form.Label>
              <Form.Control value={undoReason} maxLength={200} placeholder="e.g. Scanned the wrong person" onChange={(e) => setUndoReason(e.target.value)} />
            </Form.Group>
          </>
        )}
      </ConfirmDialog>

      <WalkInDialog
        show={walkInOpen}
        eventId={eventId}
        scheduleId={activeScheduleId}
        onClose={() => setWalkInOpen(false)}
        onAdded={(text) => { setWalkInOpen(false); setFeedback({ variant: 'success', text }); fetchAll() }}
      />

      {openToAll ? (
        <Alert variant="secondary" className="small">
          <i className="bi bi-door-open me-1" /> This event is open to everyone, so it takes no registrations: there are no seats, waiting list or tickets to check in.
        </Alert>
      ) : isHelper ? (
        <Alert variant="secondary" className="small">
          <i className="bi bi-person-badge me-1" /> You're helping run this event as staff. You can check people in. Only the organizer can remove participants, add walk-ins, undo check-ins or change the number of seats.
        </Alert>
      ) : readOnly ? (
        <Alert variant="secondary" className="small">
          <i className="bi bi-eye me-1" /> You're viewing this event as an admin. Only its organizer can check people in, remove participants or change the number of seats.
        </Alert>
      ) : (
        <CapacityEditor eventId={eventId} current={capacity} queueFrozen={queueFrozen} registeredCount={participants.filter((p) => p.status === 'registered').length} onSaved={fetchAll} />
      )}

      <div className="filter-bar" role="search">
        <Form.Group className="filter-search" controlId="participantSearch">
          <Form.Label>Find a participant</Form.Label>
          <Form.Control type="search" placeholder="Name or university ID" value={query} onChange={(e) => setQuery(e.target.value)} />
        </Form.Group>
        <Form.Group className="filter-select" controlId="attendanceFilter">
          <Form.Label>Check-In</Form.Label>
          <Form.Select value={attendanceFilter} onChange={(e) => setAttendanceFilter(e.target.value)}>
            <option value="">Everyone</option>
            <option value="in">Checked in ({participants.filter((p) => p.status === 'registered' && p.attendance_logs?.length > 0).length})</option>
            <option value="out">Not checked in ({participants.filter((p) => p.status === 'registered' && !p.attendance_logs?.length).length})</option>
          </Form.Select>
        </Form.Group>
      </div>
      <AppliedFilters
        chips={chips}
        onClearAll={() => { setQuery(''); setAttendanceFilter('') }}
        count={visible.length}
        total={participants.length}
        noun="participant"
      />

      {schedules.length > 1 && (
        <Form.Group className="mb-4" style={{ maxWidth: 420 }} controlId="activeSchedule">
          <Form.Label className="fw-semibold">
            <i className="bi bi-calendar-event me-1" aria-hidden="true" /> Session to check people into
          </Form.Label>
          <Form.Select value={activeScheduleId} onChange={(e) => setActiveScheduleId(e.target.value)}>
            {schedules.map((s) => (
              <option key={s.id} value={s.id}>
                {s.session_title} — {formatDateTime(s.start_datetime)}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
      )}


      {feedback && <Alert variant={feedback.variant} dismissible onClose={() => setFeedback(null)}>{feedback.text}</Alert>}
      {isOrganizer && listFinal && (
        <Alert variant="secondary" className="small">
          <i className="bi bi-lock me-1" /> This event is over, so its participant list is final: it's the record the attendance report is built on, and no one can be removed.
        </Alert>
      )}

      <Tabs defaultActiveKey={searchParams.get('tab') ?? 'registered'} className="mb-3">
        <Tab eventKey="registered" title={`Registered (${registered.length})`}>
          <ParticipantTable
            rows={registered}
            busyId={busyId}
            onCheckIn={canCheckIn ? manualCheckIn : undefined}
            onRemove={readOnly || listFinal ? undefined : askToRemove}
            scheduleTitleById={scheduleTitleById}
            multiSession={schedules.length > 1}
            hasQuery={!!needle}
          />
        </Tab>
        <Tab eventKey="waitlisted" title={`Waiting list (${waitlisted.length})`}>
          {queueFrozen && waitlisted.length > 0 && (
            <Alert variant="secondary" className="small">
              <i className="bi bi-door-open me-1" /> The waiting list closed 24 hours before the event, so it no longer moves by itself.
              {!readOnly && ' If someone from it turns up and a seat is free, add them with Add walk-in.'}
            </Alert>
          )}
          <ParticipantTable
            rows={waitlisted}
            queueView
            busyId={busyId}
            onRemove={readOnly || listFinal ? undefined : askToRemove}
            scheduleTitleById={scheduleTitleById}
            hasQuery={!!needle}
          />
        </Tab>
        <Tab eventKey="cancelled" title={`Cancelled (${cancelled.length})`}>
          <ParticipantTable rows={cancelled} busyId={busyId} scheduleTitleById={scheduleTitleById} hasQuery={!!needle} cancelledView />
        </Tab>
        <Tab eventKey="log" title={`Check-In Log (${visibleLog.length})`}>
          <CheckInLogTable rows={visibleLog} onUndo={readOnly ? undefined : (log) => { setUndoError(null); setUndoing(log) }} />
        </Tab>
        {!isHelper && (
          <Tab eventKey="staff" title={`Staff${staffApplications.some((a) => a.status === 'pending') ? ` (${staffApplications.filter((a) => a.status === 'pending').length} to review)` : ` (${staffApplications.filter((a) => a.status === 'approved').length})`}`}>
            <StaffApplications
              eventId={eventId}
              rows={staffApplications}
              canDecide={isOrganizer}
              onChanged={(text) => { setFeedback({ variant: 'success', text }); fetchAll() }}
            />
          </Tab>
        )}
      </Tabs>
    </>
  )
}

function ParticipantTable({ rows, busyId, onCheckIn, onRemove, scheduleTitleById, multiSession, hasQuery, queueView, cancelledView }) {
  if (rows.length === 0) {
    return <EmptyState compact>{hasQuery ? 'No one here matches these filters.' : 'Nobody here yet.'}</EmptyState>
  }

  return (
    <Table responsive hover className="align-middle table-stack">
      <thead>
        <tr>
          <th>University ID</th>
          <th>Name</th>
          <th>Status</th>
          {queueView && <th>Joined the queue</th>}
          {cancelledView && <th>Cancelled</th>}
          {!queueView && !cancelledView && <th>Attendance</th>}
          {(onCheckIn || onRemove) && <th></th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td data-label="University ID">{p.user.university_id}</td>
            <td className="cell-primary">{p.user.full_name}</td>
            <td data-label="Status"><StatusBadge status={p.status} position={p.waitlist_position} /></td>
            {queueView && (
              <td data-label="Joined the queue" className="small text-secondary">
                {formatDateTime(p.registered_at)}
              </td>
            )}
            {cancelledView && (
              <td data-label="Cancelled" className="small text-secondary">
                {p.cancelled_at ? formatDateTime(p.cancelled_at) : '—'}
              </td>
            )}
            {!queueView && !cancelledView && <td data-label="Attendance" className="cell-wide">
              {p.attendance_logs?.length > 0 ? (
                <div className="d-flex flex-wrap gap-2">
                  {p.attendance_logs.map((log) => (
                    <AttendanceStamp
                      key={log.id}
                      attended
                      label={log.schedule_id ? scheduleTitleById[log.schedule_id] ?? 'Session' : 'Checked in'}
                    />
                  ))}
                </div>
              ) : (
                <AttendanceStamp label={multiSession ? 'No sessions yet' : 'Not checked in'} />
              )}
            </td>}
            {(onCheckIn || onRemove) && (
              <td className="cell-actions">
                <div className="d-flex gap-2">
                  {onCheckIn && (
                    <Button size="sm" variant="outline-light" disabled={busyId === p.id} onClick={() => onCheckIn(p)}>
                      {busyId === p.id ? <Spinner size="sm" animation="border" /> : 'Manual Check-In'}
                    </Button>
                  )}
                  {onRemove && !(p.attendance_logs?.length > 0) && (
                    <Button size="sm" variant="outline-danger" disabled={busyId === p.id} onClick={() => onRemove(p)}>
                      {busyId === p.id ? <Spinner size="sm" animation="border" /> : 'Remove'}
                    </Button>
                  )}
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

function CheckInLogTable({ rows, onUndo }) {
  if (rows.length === 0) {
    return <EmptyState compact>No check-ins recorded yet.</EmptyState>
  }

  return (
    <Table responsive hover className="align-middle table-stack">
      <thead>
        <tr>
          <th>Time</th>
          <th>Participant</th>
          <th>Session</th>
          <th>Method</th>
          <th>Recorded by</th>
          {onUndo && <th></th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((log) => (
          <tr key={log.id}>
            <td data-label="Time" className="small">
              {formatDateTime(log.checked_in_at)}
              {log.minutes_late && <div className="mt-1"><LateBadge>{log.minutes_late} min late</LateBadge></div>}
            </td>
            <td className="cell-primary">
              {log.registration?.user?.full_name}
              <span className="text-secondary"> ({log.registration?.user?.university_id})</span>
            </td>
            <td data-label="Session">{log.schedule?.session_title ?? '—'}</td>
            <td data-label="Method">
              <span className="d-inline-flex align-items-center gap-1">
                <i className={`bi ${log.check_in_method === 'qr_scan' ? 'bi-qr-code-scan' : 'bi-pencil-square'}`} />
                {log.check_in_method === 'qr_scan' ? 'QR Scan' : 'Manual'}
              </span>
            </td>
            <td data-label="Recorded by">{log.scanner?.full_name ?? '—'}</td>
            {onUndo && (
              <td className="cell-actions">
                <Button size="sm" variant="outline-danger" onClick={() => onUndo(log)}>Undo</Button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

/**
 * Event Capacity Management: change the seat limit. Extra seats go to the
 * waiting list first — the people at the front are moved into them
 * automatically and emailed — never to newcomers.
 */
function CapacityEditor({ eventId, current, queueFrozen, registeredCount, onSaved }) {
  const [value, setValue] = useState(String(current ?? ''))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [venueCheck, setVenueCheck] = useState(null) // what Module 3 (Venue Booking) said

  if (current === null) return null

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const res = await client.patch(`/api/events/${eventId}/capacity`, { max_capacity: Number(value) })
      setVenueCheck(res.data.venue_check ?? null)
      setSaved(true)
      await onSaved()
    } catch (err) {
      setVenueCheck(err.response?.data?.venue_check ?? null)
      setError(err.response?.data?.errors?.max_capacity?.[0] ?? err.response?.data?.message ?? "Capacity couldn't be changed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Form onSubmit={save} className="panel mb-4" style={{ maxWidth: 520 }}>
      <Form.Group controlId="capacity">
        <Form.Label className="fw-semibold">Seats</Form.Label>
        <div className="d-flex gap-2">
          <Form.Control
            type="number"
            min={0}
            value={value}
            onChange={(e) => { setValue(e.target.value); setSaved(false) }}
            isInvalid={!!error}
            style={{ maxWidth: 140 }}
          />
          <Button type="submit" variant="outline-light" disabled={busy || value === '' || Number(value) === current}>
            {busy ? <Spinner size="sm" animation="border" /> : 'Update seats'}
          </Button>
        </div>
        <Form.Text className="text-secondary">
          {registeredCount} taken. 0 means no limit.{' '}
          {queueFrozen
            ? 'The waiting list has closed (the event is within 24 hours), so any seats you add are given out at the door with Add walk-in.'
            : 'Any seats you add go to the waiting list first, in order.'}
        </Form.Text>
        {error && <div className="invalid-feedback d-block">{error}</div>}
        {saved && <div className="small mt-1" style={{ color: 'var(--teal)' }}>Seats updated.</div>}
        <VenueCheckNote check={venueCheck} />
      </Form.Group>
    </Form>
  )
}

/** Says what the Venue Booking module (Module 3) reported for this event's room. */
function VenueCheckNote({ check }) {
  if (!check || check.status === 'not_configured') return null
  const text = {
    found: `Checked with Venue Booking: ${check.venue_name} holds ${check.venue_capacity} people.`,
    no_venue: "Venue Booking has no approved venue for this event yet, so room size wasn't checked.",
    unavailable: "Venue Booking couldn't be reached, so room size wasn't checked. Make sure the seats fit the room.",
  }[check.status]
  return text ? <div className="small text-secondary mt-1"><i className="bi bi-building me-1" aria-hidden="true" />{text}</div> : null
}

/**
 * Adding someone who turned up without registering: type their university
 * ID, confirm it's the right person, add them to a free seat — and usually
 * check them in at the same moment.
 */
function WalkInDialog({ show, eventId, scheduleId, onClose, onAdded }) {
  const [universityId, setUniversityId] = useState('')
  const [person, setPerson] = useState(null)
  const [checkIn, setCheckIn] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  function reset() {
    setUniversityId('')
    setPerson(null)
    setCheckIn(true)
    setError(null)
  }

  async function lookup(e) {
    e.preventDefault()
    if (!universityId.trim()) return
    setBusy(true)
    setError(null)
    setPerson(null)
    try {
      const res = await client.get(`/api/events/${eventId}/walk-ins/lookup`, { params: { university_id: universityId.trim() } })
      setPerson(res.data)
    } catch (err) {
      setError(err.response?.data?.message ?? "That ID couldn't be looked up. Try again.")
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    setBusy(true)
    setError(null)
    try {
      const res = await client.post(`/api/events/${eventId}/walk-ins`, {
        university_id: person.university_id,
        check_in: checkIn,
        schedule_id: scheduleId || null,
      })
      const name = person.full_name
      reset()
      onAdded(
        res.data.checked_in
          ? `${name} was added and checked in.`
          : res.data.check_in_error
            ? `${name} was added, but not checked in: ${res.data.check_in_error}`
            : `${name} was added to the event.`,
      )
    } catch (err) {
      setError(err.response?.data?.errors?.university_id?.[0] ?? err.response?.data?.message ?? "They couldn't be added. Try again.")
    } finally {
      setBusy(false)
    }
  }

  // Once the waiting list has frozen, someone from it who turned up can
  // take a free seat here like any walk-in.
  const blocked = person && (person.current_status === 'registered' || (person.current_status === 'waitlisted' && !person.queue_frozen))
  const full = person && person.seats_left === 0

  return (
    <Modal show={show} onHide={() => { reset(); onClose() }} centered>
      <Modal.Header closeButton><Modal.Title className="h6">Add a walk-in</Modal.Title></Modal.Header>
      <Modal.Body>
        <Form onSubmit={lookup} className="mb-3">
          <Form.Label htmlFor="walkInId">University ID</Form.Label>
          <div className="d-flex gap-2">
            <Form.Control id="walkInId" autoFocus autoComplete="off" value={universityId} onChange={(e) => { setUniversityId(e.target.value); setPerson(null) }} placeholder="e.g. 24WMR12345" />
            <Button type="submit" variant="outline-light" disabled={busy || !universityId.trim()}>Look up</Button>
          </div>
        </Form>

        {person && (
          <div className="panel mb-3">
            <p className="fw-semibold mb-0">{person.full_name}</p>
            <p className="small text-secondary mb-0">{person.university_id}{person.faculty && ` · ${person.faculty}`}</p>
            {person.current_status === 'registered' && <p className="small mt-2 mb-0">Already has a seat at this event.</p>}
            {person.current_status === 'waitlisted' && (
              <p className="small mt-2 mb-0">
                #{person.waitlist_position} on the waiting list.{' '}
                {person.queue_frozen ? "The list has closed, so they can take a free seat now that they're here." : "They'll get the next free seat automatically."}
              </p>
            )}
            {!blocked && full && <p className="small mt-2 mb-0">The event is full, so they can't be added.</p>}
          </div>
        )}

        {person && !blocked && !full && (
          <Form.Check id="walkInCheckIn" label="Check them in now" checked={checkIn} onChange={(e) => setCheckIn(e.target.checked)} />
        )}

        {error && <Alert variant="danger" className="small mt-3 mb-0">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-light" onClick={() => { reset(); onClose() }}>Cancel</Button>
        <Button className="btn-brand" disabled={!person || blocked || full || busy} onClick={add}>
          {busy ? <Spinner size="sm" animation="border" /> : checkIn ? 'Add and check in' : 'Add to event'}
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

/**
 * Event Staff: who has offered to help run this event. The organizer
 * approves or declines; approved staff can check people in and nothing else.
 */
function StaffApplications({ eventId, rows, canDecide, onChanged }) {
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(null) // { application, decision } for reject / revoke

  async function decide(application, decision) {
    setBusyId(application.id)
    setError(null)
    try {
      await client.patch(`/api/events/${eventId}/staff/${application.id}`, { decision })
      setConfirming(null)
      const name = application.user.full_name
      onChanged({
        approve: `${name} is now on the staff and has been emailed.`,
        reject: `${name}'s application was declined and they've been emailed.`,
        revoke: `${name} was removed from the staff and has been emailed.`,
      }[decision])
    } catch (err) {
      setError(err.response?.data?.message ?? "That couldn't be saved. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <p className="small text-secondary">
        Members apply from the event page to help run it. Approved staff can check people in at this event; they can't remove
        participants, add walk-ins, undo check-ins, change seats or see contact details.
      </p>

      <ConfirmDialog
        show={!!confirming}
        title={confirming?.decision === 'revoke' ? `Remove ${confirming?.application.user.full_name} from the staff?` : `Decline ${confirming?.application.user.full_name ?? ''}?`}
        confirmLabel={confirming?.decision === 'revoke' ? 'Remove from staff' : 'Decline application'}
        busy={busyId === confirming?.application.id}
        error={error}
        onConfirm={() => decide(confirming.application, confirming.decision)}
        onCancel={() => setConfirming(null)}
      >
        {confirming?.decision === 'revoke'
          ? "They'll stop being able to check people in straight away and will be emailed. They can't apply again for this event."
          : "They'll be emailed. They can't apply again for this event."}
      </ConfirmDialog>

      {error && !confirming && <Alert variant="danger" className="small">{error}</Alert>}

      {rows.length === 0 ? (
        <EmptyState compact>No one has applied to help yet.</EmptyState>
      ) : (
        <Table responsive hover className="align-middle table-stack">
          <thead>
            <tr>
              <th>Staff member</th>
              <th>Note</th>
              <th>Status</th>
              <th>Applied</th>
              {canDecide && <th></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="cell-primary">
                  {a.user.full_name}
                  <div className="small text-secondary">{a.user.university_id}{a.user.faculty && ` · ${a.user.faculty}`}</div>
                </td>
                <td data-label="Note" className="small cell-wide">{a.message ?? <span className="text-secondary">—</span>}</td>
                <td data-label="Status">
                  <StaffStatusBadge status={a.status} />
                  {a.decider && ['approved', 'rejected', 'revoked'].includes(a.status) && (
                    <div className="small text-secondary mt-1">by {a.decider.full_name}, {formatDateTime(a.decided_at)}</div>
                  )}
                </td>
                <td data-label="Applied" className="small text-secondary">{formatDateTime(a.created_at)}</td>
                {canDecide && (
                  <td className="cell-actions">
                    <div className="d-flex gap-2">
                      {a.status === 'pending' && (
                        <>
                          <Button size="sm" className="btn-brand" disabled={busyId === a.id} onClick={() => decide(a, 'approve')}>
                            {busyId === a.id ? <Spinner size="sm" animation="border" /> : 'Approve'}
                          </Button>
                          <Button size="sm" variant="outline-danger" disabled={busyId === a.id} onClick={() => { setError(null); setConfirming({ application: a, decision: 'reject' }) }}>Decline</Button>
                        </>
                      )}
                      {a.status === 'approved' && (
                        <Button size="sm" variant="outline-danger" disabled={busyId === a.id} onClick={() => { setError(null); setConfirming({ application: a, decision: 'revoke' }) }}>Remove from staff</Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  )
}
