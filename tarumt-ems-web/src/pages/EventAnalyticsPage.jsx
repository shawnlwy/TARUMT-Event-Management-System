/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  Analytics dashboard across events.
 */

import { useEffect, useState } from 'react'
import { Alert, Button, Form, Table } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import client from '../api/client'
import PageHeader from '../components/PageHeader'
import PageLoading from '../components/PageLoading'
import { useAuth } from '../context/useAuth'
import { downloadFile } from '../lib/download'
import { roleOf } from '../lib/roles'

/**
 * Event Analytics Dashboard — all the events an organiser runs (every event
 * for an admin) compared side by side, where the attendance report covers
 * one event at a time. Backed by GET /api/registration/analytics.
 */
export default function EventAnalyticsPage() {
  const { user } = useAuth()
  const isAdmin = roleOf(user) === 'admin'
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [filters, setFilters] = useState({})
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    let live = true
    client.get('/api/registration/analytics', { params: filters })
      .then((r) => { if (live) { setData(r.data); setError('') } })
      .catch((e) => { if (live) setError(e.response?.data?.message ?? 'Could not load the figures. Try again in a moment.') })
    return () => { live = false }
  }, [filters])

  function apply(e) {
    e.preventDefault()
    setFilters({ ...(from && { from }), ...(to && { to }) })
  }

  async function exportCsv() {
    setExporting(true)
    try {
      await downloadFile(`/api/registration/analytics/export?${new URLSearchParams(filters)}`, 'event-analytics.csv')
    } catch {
      setError('Could not download the CSV. Try again in a moment.')
    } finally {
      setExporting(false)
    }
  }

  const rate = (value) => (value === null ? '—' : `${value}%`)
  // Ratings come from Module 5's rating-summary web service.
  const stars = (value) => (value === null || value === undefined ? '—' : `${value} ★`)

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Event Analytics — All Events' : 'Event Analytics — My Events'}
        subtitle="Events that take registrations. Attendance and no-show rates count only events that have ended."
        actions={<>
          <Button variant="outline-light" disabled={!data || exporting} onClick={exportCsv}>
            <i className="bi bi-download me-1" aria-hidden="true" />{exporting ? 'Downloading…' : 'Download CSV'}
          </Button>
          <Link className="venue-overview-link" to="/feedback">Back to Feedback</Link>
        </>}
      />

      <Form className="panel d-flex flex-wrap gap-3 align-items-end mb-4" onSubmit={apply}>
        <Form.Group controlId="analyticsFrom">
          <Form.Label>Events starting from</Form.Label>
          <Form.Control type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </Form.Group>
        <Form.Group controlId="analyticsTo">
          <Form.Label>To</Form.Label>
          <Form.Control type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </Form.Group>
        <Button type="submit" className="btn-brand">Show these dates</Button>
        {(filters.from || filters.to) && (
          <Button variant="link" className="link-light" onClick={() => { setFrom(''); setTo(''); setFilters({}) }}>Show all dates</Button>
        )}
      </Form>

      {error && <Alert variant="danger">{error}</Alert>}
      {!data && !error && <PageLoading />}

      {data && (
        <>
          <div className="stat-grid mb-4">
            <Stat icon="bi-calendar-event" label="Events" value={data.total_events} />
            <Stat icon="bi-people" label="Confirmed seats" value={data.registered} />
            <Stat icon="bi-hourglass-split" label="On waiting lists" value={data.waitlisted} />
            <Stat icon="bi-check2-circle" label="Attendance rate" value={rate(data.attendance_rate)} />
            <Stat icon="bi-person-x" label="No-show rate" value={rate(data.no_show_rate)} />
            <Stat icon="bi-person-dash" label="No-shows" value={data.no_show} />
            <Stat icon="bi-star" label={`Average rating${data.rating_responses ? ` (${data.rating_responses})` : ''}`} value={stars(data.average_rating)} />
          </div>

          <div className="row g-3 mb-4">
            <div className="col-lg-6"><Comparison title="By month the event starts" groups={data.monthly} /></div>
            <div className="col-lg-6"><Comparison title="By category" groups={data.categories} /></div>
          </div>

          <section className="panel">
            <h2 className="h6">Each event</h2>
            {data.events.length === 0 ? (
              <p className="text-secondary mb-0">No events in these dates.</p>
            ) : (
              <Table responsive hover className="mb-0 table-stack">
                <thead>
                  <tr><th>Event</th><th>Category</th><th>Confirmed</th><th>Waiting</th><th>Attended</th><th>No-show</th><th>Rating</th></tr>
                </thead>
                <tbody>
                  {data.events.map((row) => (
                    <tr key={row.id}>
                      <td className="cell-primary">
                        <Link
                          className="link-body-emphasis link-offset-2 link-underline-opacity-25 link-underline-opacity-100-hover fw-medium"
                          to={`/events/${row.id}/report`}
                        >
                          {row.title}
                        </Link>
                      </td>
                      <td data-label="Category">{row.category}</td>
                      <td data-label="Confirmed">{row.registered}</td>
                      <td data-label="Waiting">{row.waitlisted}</td>
                      <td data-label="Attended">{row.attended}</td>
                      <td data-label="No-show">{row.no_show ?? <span className="text-secondary">not ended</span>}</td>
                      <td data-label="Rating">
                        {row.rating === null
                          ? <span className="text-secondary">—</span>
                          : <>{stars(row.rating)} <span className="text-secondary small">({row.rating_responses})</span></>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </section>
        </>
      )}
    </>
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

const percent = (part, whole) => (whole > 0 ? (part / whole) * 100 : 0)

/**
 * Ended events only: full bar is total seats available — green is attended,
 * red is registered but no-show, and the remaining empty track is seats left
 * unregistered. Seats in upcoming events are noted under the name.
 */
function Comparison({ title, groups }) {
  const rows = Object.entries(groups ?? {})

  return (
    <section className="panel h-100">
      <h2 className="h6 mb-1">{title}</h2>
      <p className="text-secondary small mb-2">
        Ended events: full bar is total seats — green attended, red no-show, empty unregistered seats left.
      </p>
      <div className="chart-legend small text-secondary mb-3">
        <span className="d-inline-flex align-items-center gap-1">
          <i className="legend-swatch on-time" aria-hidden="true" /> Attended
        </span>
        <span className="d-inline-flex align-items-center gap-1">
          <i className="legend-swatch no-show" aria-hidden="true" /> No-show
        </span>
        <span className="d-inline-flex align-items-center gap-1">
          <i className="legend-swatch empty-seats" aria-hidden="true" /> Seats left
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="text-secondary small mb-0">No events in these dates.</p>
      ) : (
        <ul className="bar-chart bar-chart-stacked">
          {rows.map(([name, g]) => {
            const totalSeats = Math.max(g.ended_capacity ?? 0, g.ended_registered ?? 0)
            const attended = g.attended ?? 0
            const noShow = Math.max(0, (g.ended_registered ?? 0) - attended)
            const seatsLeft = Math.max(0, totalSeats - attended - noShow)
            const hasEnded = totalSeats > 0

            return (
              <li key={name}>
                <div className="bar-row-head">
                  <div className="bar-label">
                    <span className="fw-semibold">{name}</span>
                    {g.upcoming_registered > 0 && (
                      <span className="text-secondary small">+{g.upcoming_registered} seats in upcoming events</span>
                    )}
                  </div>
                  {hasEnded ? (
                    <div className="bar-value text-secondary">
                      <strong className="text-body">{attended}</strong> came ·{' '}
                      <strong className="text-body">{noShow}</strong> no-show ·{' '}
                      <strong className="text-body">{seatsLeft}</strong> left{' '}
                      <span>({totalSeats} seats)</span>
                    </div>
                  ) : (
                    <div className="text-secondary small">Not ended yet</div>
                  )}
                </div>
                {hasEnded && (
                  <div
                    className="bar-track bar-track-capacity"
                    role="img"
                    title={`Total seats: ${totalSeats} | Attended: ${attended} | No-show: ${noShow} | Seats left: ${seatsLeft}`}
                    aria-label={`${attended} attended, ${noShow} no-show, ${seatsLeft} seats left out of ${totalSeats} total seats`}
                  >
                    {attended > 0 && (
                      <span
                        className="bar-fill on-time bar-fill-min"
                        style={{ width: `${percent(attended, totalSeats)}%` }}
                      />
                    )}
                    {noShow > 0 && (
                      <span
                        className="bar-fill no-show bar-fill-min"
                        style={{ width: `${percent(noShow, totalSeats)}%` }}
                      />
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
