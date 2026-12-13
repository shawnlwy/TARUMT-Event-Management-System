/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import AuthLayout from './AuthLayout'
import OtpInput from './OtpInput'
import { authApi } from '../../api/authApi'
import { useAuth } from '../../context/useAuth'
import { getApiError } from '../../utils/apiError'
import '../../styles/mfa.css'

const emptyCode = () => Array(6).fill('')
const deadline = (seconds) => Date.now() + Math.max(0, Number(seconds) || 0) * 1000
const remaining = (end, now) => Math.max(0, Math.ceil((end - now) / 1000))
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const stageTitles = {
  email: ['Verify your email', 'Enter the verification code sent to your administrator email.'],
  enroll: ['Set up your authenticator', 'Protect your administrator account with an authenticator app.'],
  totp: ['Two-factor authentication', 'Enter the code from your authenticator app.'],
}

function SetupQr({ uri, secret }) {
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(uri, { width: 220, margin: 4, errorCorrectionLevel: 'M' })
      .then((url) => { if (!cancelled) setImage(url) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [uri])
  return (
    <div className="mfa-setup">
      <p>Open Google Authenticator, add an account and scan this QR code.</p>
      {image ? <img className="mfa-qr" src={image} alt="Scan with your authenticator app" /> :
        <p role="status">{failed ? 'QR code unavailable. Use the setup key below.' : 'Generating QR code...'}</p>}
      <details>
        <summary>Enter a setup key instead</summary>
        <p>Select time-based verification in your app.</p>
        <code className="mfa-secret">{secret}</code>
      </details>
      <small>Keep this QR code and setup key private.</small>
    </div>
  )
}

function mfaError(error) {
  const message = error.response?.data?.message
  const allowed = [
    'Invalid or expired MFA challenge.', 'Invalid or expired verification code.',
    'MFA challenge is expiring. Start login again.', 'Email verification is not available for this challenge.',
    'Complete the required MFA setup step first.', 'Unable to send the verification email. Start again later.',
  ]
  return allowed.includes(message) ? message : getApiError(error)
}

function AdminMfaForm({ initialChallenge, email, onCancel, onSuccess }) {
  const { completeMfa } = useAuth()
  const [challenge, setChallenge] = useState(initialChallenge)
  const [expiry, setExpiry] = useState(() => deadline(initialChallenge.expires_in))
  const [resendAt, setResendAt] = useState(() => deadline(initialChallenge.resend_after))
  const [now, setNow] = useState(() => Date.now())
  const [digits, setDigits] = useState(emptyCode)
  const [recovery, setRecovery] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [restart, setRestart] = useState(false)
  const stage = challenge.stage
  const timeLeft = remaining(expiry, now)
  const resendLeft = remaining(resendAt, now)
  const code = recovery ? recoveryCode.trim() : digits.join('')
  const validCode = recovery ? /^[0-9a-fA-F]{32}$/.test(code.replaceAll('-', '')) : /^\d{6}$/.test(code)
  const [title, subtitle] = stageTitles[stage] ?? ['Verification unavailable', 'Return to sign in and try again.']

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  function updateChallenge(data) {
    if (!stageTitles[data.stage] || !/^[a-f0-9]{64}$/.test(data.challenge_id)) {
      throw new Error('Invalid MFA challenge.')
    }
    setChallenge(data)
    setExpiry(deadline(data.expires_in))
    setResendAt(deadline(data.resend_after))
    setNow(Date.now())
    setDigits(emptyCode())
    setRecovery(false)
    setRecoveryCode('')
  }

  function handleError(failure) {
    setError(mfaError(failure))
    const message = failure.response?.data?.message
    if (['Invalid or expired MFA challenge.', 'MFA challenge is expiring. Start login again.',
      'Too many verification attempts. Try again later.'].includes(message)) setRestart(true)
    const retry = Number(failure.response?.data?.retry_after)
    if (Number.isFinite(retry) && retry > 0) setResendAt(deadline(retry))
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || restart || Date.now() >= expiry || !validCode) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (stage === 'email') {
        const response = await authApi.verifyMfaEmail({ challenge_id: challenge.challenge_id, otp: code })
        updateChallenge(response.data)
      } else if (stage === 'enroll' || stage === 'totp') {
        await completeMfa({ challenge_id: challenge.challenge_id, code, recovery })
        onSuccess()
      }
    } catch (failure) {
      handleError(failure)
      setDigits(emptyCode())
      setRecoveryCode('')
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    if (busy || restart || Date.now() < resendAt) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await authApi.resendMfaEmail({ challenge_id: challenge.challenge_id })
      updateChallenge(response.data)
      setNotice('A new verification code has been sent.')
    } catch (failure) { handleError(failure) }
    finally { setBusy(false) }
  }

  return (
    <AuthLayout variant="login" title={title} subtitle={subtitle}>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <div className="auth-success" role="status">{notice}</div>}
      {stage === 'email' && <div className="otp-email-box"><span>Verification email sent to</span><strong>{email}</strong></div>}
      {stage === 'enroll' && !restart && timeLeft > 0 && <SetupQr key={challenge.challenge_id} uri={challenge.uri} secret={challenge.secret} />}
      {stageTitles[stage] && <form className="auth-form" onSubmit={submit}>
        {recovery ? <div className="auth-field"><label htmlFor="mfa-recovery">Recovery code</label>
          <input id="mfa-recovery" value={recoveryCode} onChange={(event) => setRecoveryCode(event.target.value)} autoComplete="off" spellCheck={false} maxLength={64} disabled={busy || restart || !timeLeft} required />
        </div> : <div className="otp-field"><label>{stage === 'email' ? 'Email verification code' : 'Authenticator code'}</label>
          <OtpInput key={challenge.challenge_id} value={digits} onChange={setDigits} disabled={busy || restart || !timeLeft} />
        </div>}
        <div className={`otp-expiry ${timeLeft ? '' : 'otp-expired'}`}>{timeLeft ? `Code or request expires in ${clock(timeLeft)}` : 'Verification has expired.'}</div>
        <button type="submit" className="auth-submit" disabled={busy || restart || !timeLeft || !validCode}>{busy ? 'Verifying...' : 'Verify and continue'}</button>
      </form>}
      {stage === 'email' && <div className="otp-resend"><button type="button" className="otp-text-button" onClick={resend} disabled={busy || restart || resendLeft > 0}>{resendLeft ? `Resend code in ${resendLeft}s` : 'Resend code'}</button></div>}
      {stage === 'totp' && <div className="otp-resend"><button type="button" className="otp-text-button" disabled={busy || restart || !timeLeft} onClick={() => { setRecovery(!recovery); setDigits(emptyCode()); setRecoveryCode(''); setError('') }}>{recovery ? 'Use authenticator code instead' : 'Use a recovery code instead'}</button></div>}
      <div className="otp-resend"><button type="button" className="otp-text-button" disabled={busy} onClick={onCancel}>Back to sign in</button></div>
    </AuthLayout>
  )
}
export default AdminMfaForm
