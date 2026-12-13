/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../../components/account/AuthLayout'
import PasswordInput from '../../components/account/PasswordInput'
import OtpInput from '../../components/account/OtpInput'
import RegistrationPreview from '../../components/account/RegistrationPreview'
import { authApi } from '../../api/authApi'
import { useUi } from '../../context/useUi'
import { getApiError } from '../../utils/apiError'
import { validNewPassword } from '../../utils/passwordPolicy'
import '../../styles/registration.css'

const facultyCodes = {
  FOCS: 'WMR',
  FCCI: 'WKR',
  FAFB: 'WBR',
  FOET: 'WER',
  FOAS: 'WLR',
  FOBE: 'WAR',
  FSSH: 'WHR',
}
const blankForm = {
  university_id: '',
  full_name: '',
  email: '',
  phone: '',
  faculty: '',
  password: '',
  password_confirmation: '',
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function RegistrationVerification({ challenge, onRestart, onVerified }) {
  const [details, setDetails] = useState(challenge)
  const [digits, setDigits] = useState(Array(6).fill(''))
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const expiry = Math.max(0, Math.ceil((details.expiresAt - now) / 1000))
  const cooldown = Math.max(0, Math.ceil((details.resendAt - now) / 1000))
  const complete = digits.every((digit) => /^[0-9]$/.test(digit))
  const payload = { email: details.email, registration_id: details.id }

  async function verify(event) {
    event.preventDefault()
    if (busy || !complete || Date.now() >= details.expiresAt) return
    setBusy('verify')
    setError('')
    setSuccess('')
    try {
      await authApi.verifyRegistration({ ...payload, otp: digits.join('') })
      onVerified()
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setBusy('')
    }
  }

  async function resend() {
    if (busy || Date.now() < details.resendAt) return
    setBusy('resend')
    setError('')
    setSuccess('')
    try {
      const { data } = await authApi.resendRegistration(payload)
      const current = Date.now()
      setDetails((previous) => ({
        ...previous,
        expiresAt: current + data.expires_in * 1000,
        resendAt: current + data.resend_after * 1000,
      }))
      setNow(current)
      setDigits(Array(6).fill(''))
      setSuccess('A new verification code has been sent.')
    } catch (error) {
      if (error.response?.status === 429) {
        const retry = Number(
          error.response.data?.retry_after ??
            error.response.headers?.['retry-after'] ??
            60,
        )
        setDetails((previous) => ({
          ...previous,
          resendAt:
            Date.now() +
            (Number.isFinite(retry) && retry > 0 ? retry : 60) * 1000,
        }))
        setNow(Date.now())
      }
      setError(getApiError(error))
    } finally {
      setBusy('')
    }
  }

  return (
    <AuthLayout
      variant="login"
      title="Verify Your Email"
      subtitle="Enter the verification code to finish creating your account."
    >
      <div className="otp-email-box">
        <span>Verification email sent to</span>
        <strong>{details.email}</strong>
      </div>
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="auth-success" role="status">
          {success}
        </div>
      )}
      <form onSubmit={verify}>
        <div className="otp-field">
          <label>Verification Code</label>
          <OtpInput
            value={digits}
            onChange={setDigits}
            disabled={Boolean(busy)}
          />
        </div>
        <div className={`otp-expiry${expiry === 0 ? ' otp-expired' : ''}`}>
          {expiry
            ? `Code expires in ${formatTime(expiry)}`
            : 'Verification code expired'}
        </div>
        <button
          type="submit"
          className="auth-submit"
          disabled={Boolean(busy) || !complete || !expiry}
        >
          {busy === 'verify' ? 'Verifying...' : 'Verify & Create Account'}
        </button>
      </form>
      <div className="otp-resend">
        <p>Didn't receive the code?</p>
        <button
          type="button"
          className="otp-text-button"
          disabled={Boolean(busy) || cooldown > 0}
          onClick={resend}
        >
          {busy === 'resend'
            ? 'Sending...'
            : cooldown
              ? `Resend Code (${formatTime(cooldown)})`
              : 'Resend Code'}
        </button>
        <small>Check your spam or junk folder.</small>
      </div>
      <p className="auth-switch">
        <button
          type="button"
          className="otp-text-button"
          disabled={Boolean(busy)}
          onClick={onRestart}
        >
          Start Registration Again
        </button>
      </p>
    </AuthLayout>
  )
}

function RegisterPage() {
  const navigate = useNavigate()
  const { notify } = useUi()
  const [form, setForm] = useState(blankForm)
  const [editingId, setEditingId] = useState(false)
  const [useOriginalId, setUseOriginalId] = useState(false)
  const [preview, setPreview] = useState(null)
  const [challenge, setChallenge] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const canSuggest =
    /^\d{7,8}$/.test(form.university_id) && Boolean(facultyCodes[form.faculty])
  const formattedId =
    canSuggest && !useOriginalId
      ? `${form.university_id.slice(0, 2)}${facultyCodes[form.faculty]}${form.university_id.slice(2)}`
      : form.university_id
  const autoFilled = formattedId !== form.university_id

  function handleChange(event) {
    const { name, value } = event.target
    setForm((previous) => ({
      ...previous,
      [name]: name === 'university_id' ? value.toUpperCase() : value,
    }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (loading || preview) return
    setError('')
    const data = {
      ...form,
      university_id: formattedId.trim().toUpperCase(),
      full_name: form.full_name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim() || null,
      faculty: form.faculty || null,
    }
    if (!/^[A-Z0-9]{1,11}$/.test(data.university_id)) {
      setError(
        'University ID must contain only letters and numbers (maximum 11).',
      )
      return
    }
    if (!validNewPassword(data.password)) {
      setError(
        'Use 8–20 characters, including uppercase, lowercase, a number and a symbol.',
      )
      return
    }
    if (data.password !== data.password_confirmation) {
      setError('Passwords do not match.')
      return
    }
    setPreview(data)
  }

  async function confirmRegistration() {
    if (!preview || loading) return
    setLoading(true)
    setError('')
    try {
      const { data } = await authApi.register(preview)
      if (
        !/^[a-f0-9]{64}$/.test(data.registration_id || '') ||
        !Number.isFinite(data.expires_in) ||
        !Number.isFinite(data.resend_after)
      ) {
        setError(
          'The verification request could not be confirmed. Please try again.',
        )
        return
      }
      const current = Date.now()
      setChallenge({
        email: preview.email,
        id: data.registration_id,
        expiresAt: current + data.expires_in * 1000,
        resendAt: current + data.resend_after * 1000,
      })
      setForm((previous) => ({
        ...previous,
        password: '',
        password_confirmation: '',
      }))
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setPreview(null)
      setLoading(false)
    }
  }

  function handleVerified() {
    notify('Registration successful. Please sign in.')
    navigate('/login', { replace: true, state: { registered: true } })
  }

  if (challenge) {
    return (
      <RegistrationVerification
        challenge={challenge}
        onRestart={() => {
          setChallenge(null)
          setError('')
        }}
        onVerified={handleVerified}
      />
    )
  }

  return (
    <AuthLayout
      variant="register"
      title="Create Account"

    >
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="full_name">Full Name</label>
          <input
            id="full_name"
            name="full_name"
            value={form.full_name}
            onChange={handleChange}
            placeholder="Enter your full name"
            autoComplete="name"
            maxLength={150}
            required
            disabled={loading}
          />
        </div>
        <div className="auth-field">
          <label htmlFor="university_id">University ID</label>
          <input
            id="university_id"
            name="university_id"
            value={editingId ? form.university_id : formattedId}
            onFocus={() => setEditingId(true)}
            onBlur={() => setEditingId(false)}
            onChange={handleChange}
            placeholder="e.g. 26WMR123456"
            maxLength={11}
            pattern="[A-Za-z0-9]+"
            required
            disabled={loading}
          />
          <small className="password-hint">
            {autoFilled
              ? 'Automatically formatted. Click the ID to edit the original digits.'
              : 'Letters and numbers only, up to 11 characters.'}
          </small>
        </div>
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>
          <input
            id="email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            placeholder="e.g. student@gmail.com"
            autoComplete="email"
            maxLength={150}
            required
            disabled={loading}
          />
        </div>
        <div className="auth-form-row">
          <div className="auth-field">
            <label htmlFor="phone">Phone Number (Optional)</label>
            <input
              id="phone"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={handleChange}
              placeholder="e.g. +60123456789"
              autoComplete="tel"
              maxLength={20}
              disabled={loading}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="faculty">Faculty (Optional)</label>
            <select
              id="faculty"
              name="faculty"
              value={form.faculty}
              onChange={handleChange}
              disabled={loading}
            >
              <option value="">Select faculty</option>
              {Object.keys(facultyCodes).map((faculty) => (
                <option key={faculty} value={faculty}>
                  {faculty}
                </option>
              ))}
            </select>
          </div>
        </div>
        {canSuggest && (
          <div className="registration-suggestion">
            <p>
              Your faculty code is inserted after the first two digits. Confirm
              that the resulting ID matches your university ID.
            </p>
            <label className="registration-original-id">
              <input
                type="checkbox"
                checked={useOriginalId}
                onChange={(event) => setUseOriginalId(event.target.checked)}
                disabled={loading}
              />
              <span>Use original ID ({form.university_id})</span>
            </label>
            {autoFilled && (
              <p className="registration-formatted-id" role="status">
                University ID: <strong>{formattedId}</strong>
              </p>
            )}
          </div>
        )}
        <PasswordInput
          id="password"
          label="Password"
          value={form.password}
          onChange={handleChange}
          placeholder="Create a password"
          autoComplete="new-password"
          minLength={8}
          maxLength={20}
          showStrength
          requireStrength
          disabled={loading}
        />
        <PasswordInput
          id="password_confirmation"
          label="Confirm Password"
          value={form.password_confirmation}
          onChange={handleChange}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          minLength={8}
          maxLength={20}
          disabled={loading}
        />
        <button type="submit" className="auth-submit" disabled={loading}>
          Review Information
        </button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Sign In</Link>
      </p>
      {preview && (
        <RegistrationPreview
          form={preview}
          busy={loading}
          onCancel={() => setPreview(null)}
          onConfirm={confirmRegistration}
        />
      )}
    </AuthLayout>
  )
}

export default RegisterPage
