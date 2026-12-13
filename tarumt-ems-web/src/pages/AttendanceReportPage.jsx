/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.8 Attendance Report Generation
 * Purpose:  Attendance report page with charts, list and print/CSV.
 */

import { useEffect, useState } from 'react'
import { Alert, Button, Col, Form, Row, Spinner, Table } from 'react-bootstrap'
import { Link, useParams } from 'react-router-dom'
import client from '../api/client'
import AppliedFilters from '../components/AppliedFilters'
import LateBadge from '../components/LateBadge'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import { downloadFile } from '../lib/download'
import { formatDateTime } from '../lib/format'

export default function AttendanceReportPage() {
  const { eventId } = useParams()
  const [summary, setSummary] = useState(null)
  const [generatedAt, setGeneratedAt] = useState(null)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)

  async function exportCsv() {
    setExporting(true)
    setExportError(null)
    try {
      await downloadFile(`/api/events/${eventId}/attendance-report/export`, `attendance-event-${eventId}.csv`)
    } catch {
      setExportError("The CSV couldn't be generated. Try again.")
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    client
      .get(`/api/events/${eventId}/attendance-report`)
      .then((res) => {
        setSummary(res.data)
        setGeneratedAt(new Date().toISOString())
      })
      .catch((err) =>
        setError(err.response?.status === 403 ? "You don't manage this event." : "The report couldn't be loaded. Refresh to try again."),
      )
  }, [eventId])

  const backButton = <Button as={Link} to={'/events/' + eventId + '/participants'} className="d-print-none" variant="outline-light" size="sm">Back to Participants</Button>
  if (error) {
    return (
      <>
        <PageHeader title="Attendance Report" actions={backButton} />
        <Alert variant="danger">{error}</Alert>
      </>
    )
  }
  if (!summary) return <PageLoading />

  return (
    <div className="attendance-report">
      <PageHeader
        title="Attendance Report"
        subtitle={summary.event_title}
        actions={
          <div className="d-flex flex-wrap gap-2 d-print-none">
            <Button variant="outline-light" size="sm" onClick={() => window.print()}>
              <i className="bi bi-printer me-1" /> Print or Save as PDF
            </Button>
            <Button className="btn-brand" size="sm" onClick={exportCsv} disabled={exporting}>
              {exporting ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-download me-1" /> Export CSV</>}
            </Button>
            {backButton}
          </div>
        }
      >
        <p className="d-none d-print-block small mt-1 mb-0">Generated {formatDateTime(generatedAt)} (Malaysia time)</p>
      </PageHeader>
      {exportError && <Alert variant="danger" className="small">{exportError}</Alert>}

      <div className="stat-grid mb-4">
        <Stat label="Registered" value={summary.registered_count} icon="bi-person-check" />
        <Stat label="Attended" value={summary.attended_count} icon="bi-check-circle" />
        <Stat label={summary.event_ended ? 'No-shows' : 'Not checked in yet'} value={summary.no_show_count} icon="bi-x-circle" />
        <Stat label="Late check-ins" value={summary.late_count} icon="bi-alarm" />
        <Stat label="Waitlisted" value={summary.waitlisted_count} icon="bi-hourglass-split" />
        <Stat label="Cancelled" value={summary.cancelled_count} icon="bi-dash-circle" />
        <Stat label="Attendance rate" value={`${summary.attendance_rate}%`} icon="bi-graph-up" />
      </div>

      <Row className="g-3 mb-4 report-charts">
        <Col lg={7}>
          <SessionChart summary={summary} />
        </Col>
        <Col lg={5}>
          <FacultyChart faculties={summary.faculties ?? []} />
        </Col>
      </Row>

      <h2 className="h5 mb-3">Attendees</h2>
      <AttendeeRoster summary={summary} query={query} setQuery={setQuery} show={show} setShow={setShow} />
    </div>
  )
}

function Stat({ label, value, icon }) {
  return (
    <div className="panel stat-panel h-100">
      <i className={`bi ${icon}`} aria-hidden="true" />
      <div className="stat-value">{value}</div>
      <div className="text-secondary small">{label}</div>
    </div>
  )
}

function percent(part, whole) {
  return whole > 0 ? (part / whole) * 100 : 0
}

/**
 * One bar per session against everyone with a seat: the on-time part and
 * the late part side by side, so a session people drifted into late stands
 * out at a glance. An event with no sessions gets a single whole-event bar.
 */
function SessionChart({ summary }) {
  const rows = summary.sessions.length > 0
    ? summary.sessions
    : [{ schedule_id: 'event', session_title: 'Whole event', attended_count: summary.attended_count, late_count: 0, registered_count: summary.registered_count, attendance_rate: summary.attendance_rate }]

  return (
    <section className="panel h-100" aria-labelledby="sessionChartTitle">
      <h2 id="sessionChartTitle" className="h6 mb-1">Attendance by session</h2>
      <p className="text-secondary small mb-3">
        {summary.is_multi_session
          ? 'People can come to some sessions and miss others, so "Attended" above means at least one session.'
          : 'Out of everyone with a confirmed seat.'}
      </p>
      <ul className="bar-chart">
        {rows.map((s) => {
          const onTime = s.attended_count - s.late_count
          return (
            <li key={s.schedule_id}>
              <div className="bar-label">
                <span className="fw-semibold">{s.session_title}</span>
                {s.start_datetime && <span className="text-secondary small">{formatDateTime(s.start_datetime)}</span>}
              </div>
              <div
                className="bar-track"
                role="img"
                aria-label={`${s.attended_count} of ${s.registered_count} attended, ${s.late_count} of them late`}
              >
                <span className="bar-fill on-time" style={{ width: `${percent(onTime, s.registered_count)}%` }} />
                <span className="bar-fill late" style={{ width: `${percent(s.late_count, s.registered_count)}%` }} />
              </div>
              <div className="bar-value">
                {s.attended_count} of {s.registered_count} <span className="text-secondary">({s.attendance_rate}%)</span>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="chart-legend small text-secondary">
        <span><span className="legend-swatch on-time" /> On time</span>
        <span><span className="legend-swatch late" /> Late (more than {summary.late_after_minutes} min after the start)</span>
        <span><span className="legend-swatch empty" /> Didn&apos;t come</span>
      </div>
    </section>
  )
}

/** Registrations per faculty, with the part that turned up filled in. */
function FacultyChart({ faculties }) {
  const largest = Math.max(1, ...faculties.map((f) => f.registered_count))

  return (
    <section className="panel h-100" aria-labelledby="facultyChartTitle">
      <h2 id="facultyChartTitle" className="h6 mb-1">Attendance by faculty</h2>
      <p className="text-secondary small mb-3">Bar length is how many registered; the filled part came.</p>
      {faculties.length === 0 ? (
        <p className="text-secondary small mb-0">Nobody has a confirmed seat yet.</p>
      ) : (
        <ul className="bar-chart">
          {faculties.map((f) => (
            <li key={f.faculty}>
              <div className="bar-label">
                <span className="fw-semibold">{f.faculty}</span>
              </div>
              <div className="bar-track bar-track-scaled" role="img" aria-label={`${f.attended_count} of ${f.registered_count} attended`}>
                <span className="bar-outline" style={{ width: `${percent(f.registered_count, largest)}%` }}>
                  <span className="bar-fill on-time" style={{ width: `${percent(f.attended_count, f.registered_count)}%` }} />
                </span>
              </div>
              <div className="bar-value">{f.attended_count} of {f.registered_count}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function lateText(a, sessionCount) {
  if (!a.minutes_late) return null
  if (sessionCount > 1 && a.sessions_late > 1) return `Late to ${a.sessions_late} sessions (up to ${a.minutes_late} min)`
  return `${a.minutes_late} min late`
}

function AttendeeRoster({ summary, query, setQuery, show, setShow }) {
  const attendees = summary.attendees ?? []
  const missingLabel = summary.event_ended ? 'No-shows' : 'Not checked in yet'
  const needle = query.trim().toLowerCase()
  const matchesShow = (a) => {
    if (show === 'attended') return a.sessions_attended > 0
    if (show === 'late') return a.sessions_late > 0
    if (show === 'noshow') return a.sessions_attended === 0
    return true
  }
  const visible = attendees
    .filter((a) => !needle || a.full_name?.toLowerCase().includes(needle) || a.university_id?.toLowerCase().includes(needle))
    .filter(matchesShow)
  const showLabels = { attended: 'Attended', late: 'Came late', noshow: missingLabel }
  const chips = [
    needle && { key: 'q', label: `“${query.trim()}”`, onRemove: () => setQuery('') },
    show && { key: 'show', label: showLabels[show], onRemove: () => setShow('') },
  ].filter(Boolean)

  if (attendees.length === 0) return <p className="text-secondary">Nobody has a confirmed seat yet.</p>

  return (
    <>
      <div className="filter-bar d-print-none" role="search">
        <Form.Group className="filter-search" controlId="rosterSearch">
          <Form.Label>Search</Form.Label>
          <Form.Control type="search" placeholder="Name or university ID" value={query} onChange={(e) => setQuery(e.target.value)} />
        </Form.Group>
        <Form.Group className="filter-select" controlId="rosterShow">
          <Form.Label>Show</Form.Label>
          <Form.Select value={show} onChange={(e) => setShow(e.target.value)}>
            <option value="">Everyone ({attendees.length})</option>
            <option value="attended">Attended ({attendees.filter((a) => a.sessions_attended > 0).length})</option>
            <option value="late">Came late ({attendees.filter((a) => a.sessions_late > 0).length})</option>
            <option value="noshow">{missingLabel} ({attendees.filter((a) => a.sessions_attended === 0).length})</option>
          </Form.Select>
        </Form.Group>
      </div>
      <div className="d-print-none">
        <AppliedFilters chips={chips} onClearAll={() => { setQuery(''); setShow('') }} count={visible.length} total={attendees.length} noun="attendee" />
      </div>
      <Table responsive hover className="align-middle mb-4 table-stack">
        <thead>
          <tr>
            <th>University ID</th>
            <th>Name</th>
            <th>Faculty</th>
            <th>{summary.session_count > 1 ? 'Sessions attended' : 'Attended'}</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((a) => (
            <tr key={a.registration_id}>
              <td data-label="University ID" className="registration-code">{a.university_id}</td>
              <td className="cell-primary">{a.full_name}</td>
              <td data-label="Faculty" className="text-secondary small">{a.faculty ?? '—'}</td>
              <td data-label={summary.session_count > 1 ? 'Sessions attended' : 'Attended'} className="cell-wide">
                <span className="d-inline-flex flex-wrap align-items-center gap-2">
                  {summary.session_count > 1
                    ? `${a.sessions_attended} of ${summary.session_count}`
                    : a.sessions_attended > 0
                      ? <span className="stamp"><i className="bi bi-check-lg" /> Yes</span>
                      : <span className="text-secondary">{summary.event_ended ? 'No-show' : 'Not yet'}</span>}
                  {lateText(a, summary.session_count) && <LateBadge>{lateText(a, summary.session_count)}</LateBadge>}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  )
}
