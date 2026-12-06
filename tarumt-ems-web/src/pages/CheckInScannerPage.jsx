import { Html5Qrcode } from 'html5-qrcode'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import client from '../api/client'

const SCANNER_ELEMENT_ID = 'qr-scanner-viewport'

export default function CheckInScannerPage() {
  const { eventId } = useParams()
  const scannerRef = useRef(null)
  const [cameraError, setCameraError] = useState(null)
  const [log, setLog] = useState([]) // [{ ok, message, at }]
  const [manualToken, setManualToken] = useState('')
  const checkingRef = useRef(false)

  useEffect(() => {
    const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID)
    scannerRef.current = scanner
    let started = false

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 220 },
        (decodedText) => submitToken(decodedText),
        () => {}, // per-frame "no QR found" — ignore, it fires constantly
      )
      .then(() => {
        started = true
      })
      .catch((err) => setCameraError(String(err)))

    return () => {
      // html5-qrcode's stop() throws synchronously (not a rejected promise)
      // if the camera never actually started — e.g. no webcam, permission
      // denied, or another app is already using it. Without the `started`
      // guard, that crashes the whole page (uncaught error) for exactly the
      // users this page most needs to fail gracefully for.
      if (!started) {
        scanner.clear()
        return
      }
      scanner.stop().catch(() => {}).finally(() => scanner.clear())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  async function submitToken(token) {
    // The camera callback keeps firing once a QR code is in frame; without
    // this guard we'd fire the same check-in dozens of times a second.
    if (checkingRef.current) return
    checkingRef.current = true

    try {
      const res = await client.post(`/api/events/${eventId}/check-in`, {
        method: 'qr_scan',
        qr_token: token,
      })
      pushLog(true, `Checked in: ${res.data.registration.user.full_name}`)
    } catch (err) {
      pushLog(false, err.response?.data?.message ?? 'Check-in failed.')
    } finally {
      setTimeout(() => {
        checkingRef.current = false
      }, 1500) // small cooldown so the same badge isn't re-submitted instantly
    }
  }

  function pushLog(ok, message) {
    setLog((prev) => [{ ok, message, at: new Date() }, ...prev].slice(0, 20))
  }

  async function submitManualToken(e) {
    e.preventDefault()
    if (!manualToken.trim()) return
    await submitToken(manualToken.trim())
    setManualToken('')
  }

  return (
    <div className="page">
      <h1>QR check-in — event #{eventId}</h1>
      <div id={SCANNER_ELEMENT_ID} className="qr-viewport" />
      {cameraError && (
        <p className="error">
          Camera unavailable ({cameraError}). You can still paste a token below.
        </p>
      )}

      <form className="form form-inline" onSubmit={submitManualToken}>
        <input
          placeholder="Paste QR token manually"
          value={manualToken}
          onChange={(e) => setManualToken(e.target.value)}
        />
        <button type="submit">Check in</button>
      </form>

      <h2>Recent scans</h2>
      <ul className="scan-log">
        {log.map((entry, i) => (
          <li key={i} className={entry.ok ? 'ok' : 'fail'}>
            [{entry.at.toLocaleTimeString()}] {entry.message}
          </li>
        ))}
      </ul>
    </div>
  )
}
