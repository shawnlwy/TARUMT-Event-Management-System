/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Camera QR scanner and ticket-code entry at the door.
 */

import { Html5Qrcode } from 'html5-qrcode'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Form, ListGroup, ProgressBar } from 'react-bootstrap'
import { Link, useParams } from 'react-router-dom'
import client, { API_BASE } from '../api/client'
import EmptyState from '../components/EmptyState'
import PageHeader from '../components/PageHeader'
import { formatDateTime, formatTime } from '../lib/format'
import { currentOrNextSession } from '../lib/sessions'

const SCANNER_ELEMENT_ID = 'qr-scanner-viewport'
const RESULT_MS = { ok: 2200, fail: 3500 } // how long the full-screen result stays up
const SAME_TICKET_IGNORE_MS = 6000 // a ticket held in front of the camera isn't re-sent
const STATS_POLL_MS = 15000 // other doors may be scanning too

/** Short confirmation tones — a busy door can't always look at the screen. */
function beep(ok) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const tones = ok ? [[880, 0], [1320, 0.12]] : [[220, 0], [180, 0.18]]
    tones.forEach(([freq, at]) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = ok ? 'sine' : 'square'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.18, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.16)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + at)
      osc.stop(ctx.currentTime + at + 0.17)
    })
    setTimeout(() => ctx.close(), 600)
  } catch {
    // no audio available — the screen still shows the result
  }
}

function photoSrc(url) {
  if (!url) return null
  if (url.startsWith('/')) return `${API_BASE}${url}`
  return /^https?:\/\//i.test(url) ? url : null
}

function initials(name) {
  return (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

/**
 * The organiser's check-in desk. Point the camera at an attendee's ticket:
 * the whole screen turns green (with the person's name, ID and photo, so
 * staff can confirm it's really them) or red (with exactly why), plus a
 * tone and a buzz — then it's ready for the next person.
 */
export default function CheckInScannerPage() {
  const { eventId } = useParams()
  const scannerRef = useRef(null)
  const startedRef = useRef(false)
  const [cameraError, setCameraError] = useState(null)
  const [log, setLog] = useState([])
  const [manualToken, setManualToken] = useState('')
  const [result, setResult] = useState(null) // { ok, title, message, person?, session? }
  const [stats, setStats] = useState(null)
  const [sound, setSound] = useState(() => localStorage.getItem('checkin-sound') !== 'off')
  const busyRef = useRef(false)
  const lastTokenRef = useRef({ token: null, at: 0 })
  const resultTimer = useRef(null)
  const soundRef = useRef(sound)

  const [schedules, setSchedules] = useState([])
  const [schedulesLoaded, setSchedulesLoaded] = useState(false)
  const [scheduleId, setScheduleId] = useState('')
  // The camera callback is wired up once per mount and reads whatever is
  // current here — a plain closure over state would see the first values.
  const scheduleIdRef = useRef('')
  const schedulesRef = useRef([])

  const loadStats = useCallback(() => {
    const query = scheduleIdRef.current ? `?schedule_id=${scheduleIdRef.current}` : ''
    return client.get(`/api/events/${eventId}/check-in-stats${query}`).then((res) => setStats(res.data)).catch(() => {})
  }, [eventId])

  useEffect(() => {
    client.get(`/api/events/${eventId}/schedules`).then((res) => {
      const sorted = [...res.data].sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime))
      setSchedules(sorted)
      schedulesRef.current = sorted
      if (sorted.length > 0) {
        const pick = String(currentOrNextSession(sorted).id)
        setScheduleId(pick)
        scheduleIdRef.current = pick
      }
      setSchedulesLoaded(true)
      loadStats()
    })
  }, [eventId, loadStats])

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') loadStats()
    }, STATS_POLL_MS)
    return () => clearInterval(id)
  }, [loadStats])

  useEffect(() => {
    const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID)
    scannerRef.current = scanner

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => submitToken(decodedText),
        () => {}, // per-frame "no QR found" — fires constantly, ignore
      )
      .then(() => {
        startedRef.current = true
      })
      .catch((err) => setCameraError(String(err)))

    return () => {
      clearTimeout(resultTimer.current)
      // html5-qrcode's stop() throws synchronously if the camera never
      // started (no webcam, permission denied, camera busy) — guard it so
      // the page fails gracefully instead of crashing.
      if (!startedRef.current) {
        scanner.clear()
        return
      }
      startedRef.current = false
      scanner.stop().catch(() => {}).finally(() => scanner.clear())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  function changeSchedule(value) {
    setScheduleId(value)
    scheduleIdRef.current = value
    setStats(null)
    loadStats()
  }

  function toggleSound() {
    const next = !sound
    setSound(next)
    soundRef.current = next
    localStorage.setItem('checkin-sound', next ? 'on' : 'off')
  }

  function pauseCamera() {
    try {
      if (startedRef.current) scannerRef.current?.pause(true)
    } catch {
      // already paused
    }
  }

  function resumeCamera() {
    try {
      if (startedRef.current) scannerRef.current?.resume()
    } catch {
      // not paused
    }
  }

  function showResult(next) {
    clearTimeout(resultTimer.current)
    setResult(next)
    pauseCamera()
    if (soundRef.current) beep(next.ok)
    navigator.vibrate?.(next.ok ? 80 : [70, 60, 70])
    resultTimer.current = setTimeout(dismissResult, next.ok ? RESULT_MS.ok : RESULT_MS.fail)
    setLog((prev) => [{ ok: next.ok, message: next.ok ? `${next.person.full_name} · ${next.person.university_id}` : next.message, at: new Date() }, ...prev].slice(0, 30))
  }

  function dismissResult() {
    clearTimeout(resultTimer.current)
    setResult(null)
    busyRef.current = false
    resumeCamera()
  }

  async function submitToken(token) {
    if (busyRef.current) return
    // The camera keeps decoding the same ticket while it's in frame.
    const last = lastTokenRef.current
    if (last.token === token && Date.now() - last.at < SAME_TICKET_IGNORE_MS) return
    lastTokenRef.current = { token, at: Date.now() }

    if (schedulesRef.current.length > 0 && !scheduleIdRef.current) {
      showResult({ ok: false, title: 'Choose a session', message: 'Select which session you are checking people into, then scan again.' })
      busyRef.current = true
      return
    }

    busyRef.current = true
    try {
      const res = await client.post(`/api/events/${eventId}/check-in`, {
        method: 'qr_scan',
        qr_token: token,
        schedule_id: scheduleIdRef.current || null,
      })
      showResult({ ok: true, title: 'Checked in', person: res.data.registration.user, session: res.data.schedule?.session_title })
      loadStats()
    } catch (err) {
      const status = err.response?.status
      const message = status === 403
        ? "You can't check people in at this event. Only its organiser and approved event staff can."
        : status === 422 || status === 404
          ? err.response?.data?.message ?? "This ticket isn't valid for this event."
          : status === 429
            ? 'Too many scans in a short time. Wait a few seconds and scan again.'
            : "The check-in couldn't be sent. Check the connection and scan again."
      showResult({ ok: false, title: 'Not checked in', message })
    }
  }

  async function submitManualToken(e) {
    e.preventDefault()
    if (!manualToken.trim()) return
    lastTokenRef.current = { token: null, at: 0 } // a typed code is always sent
    await submitToken(manualToken.trim())
    setManualToken('')
  }

  const pct = stats?.registered ? Math.round((stats.checked_in / stats.registered) * 100) : 0
  const currentSession = schedules.find((s) => String(s.id) === scheduleId)

  return (
    <>
      <PageHeader
        title="QR Check-In"
        subtitle="Point the camera at an attendee's ticket. The screen shows who it is and whether they're in."
        actions={<>
          <Button size="sm" variant="outline-light" onClick={toggleSound} aria-pressed={sound} title={sound ? 'Sound on' : 'Sound off'}>
            <i className={`bi ${sound ? 'bi-volume-up' : 'bi-volume-mute'} me-1`} /> {sound ? 'Sound on' : 'Sound off'}
          </Button>
          <Button as={Link} to={'/events/' + eventId + '/participants'} size="sm" variant="outline-light">Back to Participants</Button>
        </>
        }
      />

      <div className="checkin-layout">
        <div className="panel">
          {schedulesLoaded && schedules.length > 1 && (
            <Form.Group className="mb-3" controlId="scheduleSelect">
              <Form.Label className="fw-semibold">Checking in for</Form.Label>
              <Form.Select value={scheduleId} onChange={(e) => changeSchedule(e.target.value)}>
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.session_title} — {formatDateTime(s.start_datetime)}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          )}
          {schedules.length === 1 && currentSession && (
            <p className="small text-secondary mb-3">
              {currentSession.session_title} · {formatDateTime(currentSession.start_datetime)} – {formatTime(currentSession.end_datetime)}
            </p>
          )}

          <div className="checkin-count mb-3" aria-live="polite">
            <div className="d-flex justify-content-between align-items-baseline mb-1">
              <span className="small text-secondary">Checked in</span>
              <span><strong className="checkin-count-number">{stats?.checked_in ?? '–'}</strong> <span className="text-secondary">/ {stats?.registered ?? '–'}</span></span>
            </div>
            <ProgressBar now={pct} />
          </div>

          <div className="qr-viewport mb-3" id={SCANNER_ELEMENT_ID} />

          {cameraError && (
            <Alert variant="warning" className="small">
              {/permission|notallowed/i.test(cameraError)
                ? "Camera access is blocked. Allow the camera for this site in your browser's address bar, or type the ticket code below."
                : /secure|https/i.test(cameraError)
                  ? 'This browser only allows the camera on a secure (https) page. On a phone, open the https:// address shown by npm run dev:lan.'
                  : "The camera couldn't be started. You can still type the ticket code below."}
            </Alert>
          )}

          <Form className="d-flex gap-2" onSubmit={submitManualToken}>
            <Form.Control
              aria-label="Ticket code"
              placeholder="Or type / paste the ticket code"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              autoComplete="off"
            />
            <Button type="submit" className="btn-brand text-nowrap">Check In</Button>
          </Form>
        </div>

        <div>
          <h2 className="h5 mb-3">Recent scans</h2>
          {log.length === 0 && <EmptyState compact>Nothing scanned yet. Results appear here as you scan.</EmptyState>}
          <ListGroup>
            {log.map((entry, i) => (
              <ListGroup.Item key={i} className="d-flex align-items-center gap-2 bg-transparent">
                <Badge bg={entry.ok ? 'success' : 'danger'} pill>
                  <i className={`bi ${entry.ok ? 'bi-check' : 'bi-x'}`} />
                </Badge>
                <span className={`scan-log-item ${entry.ok ? 'ok' : 'fail'}`}>{entry.message}</span>
                <span className="text-secondary small ms-auto text-nowrap">{formatTime(entry.at)}</span>
              </ListGroup.Item>
            ))}
          </ListGroup>
        </div>
      </div>

      {result && <ScanResult result={result} onDismiss={dismissResult} />}
    </>
  )
}

/** The full-screen verdict: readable from arm's length, dismissed by a tap. */
function ScanResult({ result, onDismiss }) {
  const { ok, title, message, person, session } = result
  const src = photoSrc(person?.profile_photo_url)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onDismiss()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDismiss])

  return (
    <div className={`scan-result ${ok ? 'ok' : 'fail'}`} role="alertdialog" aria-live="assertive" aria-label={title} onClick={onDismiss}>
      <div className="scan-result-card">
        <i className={`bi ${ok ? 'bi-check-circle-fill' : 'bi-x-octagon-fill'} scan-result-icon`} aria-hidden="true" />
        <p className="scan-result-title">{title}</p>
        {ok && person && (
          <>
            {src
              ? <img className="scan-result-photo" src={src} alt="" />
              : <span className="scan-result-photo initials" aria-hidden="true">{initials(person.full_name)}</span>}
            <p className="scan-result-name">{person.full_name}</p>
            <p className="scan-result-meta">
              {person.university_id}{person.faculty && ` · ${person.faculty}`}
              {session && <><br />{session}</>}
            </p>
          </>
        )}
        {!ok && <p className="scan-result-message">{message}</p>}
        <p className="scan-result-hint">Tap anywhere to scan the next ticket</p>
      </div>
    </div>
  )
}
