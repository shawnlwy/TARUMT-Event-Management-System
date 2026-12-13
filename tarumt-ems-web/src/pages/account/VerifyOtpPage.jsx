/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from 'react'

import { Link, Navigate, useNavigate } from 'react-router-dom'

import AuthLayout from '../../components/account/AuthLayout'
import OtpInput from '../../components/account/OtpInput'

import { authApi } from '../../api/authApi'
import { getApiError } from '../../utils/apiError'

import {
  getRecovery,
  startRecovery,
  updateResendCooldown,
  saveResetAuthorization,
  clearRecovery,
} from '../../utils/passwordRecovery'

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60

  return (
    String(minutes).padStart(2, '0') + ':' + String(remaining).padStart(2, '0')
  )
}

function VerifyOtpPage() {
  const navigate = useNavigate()

  const [recovery, setRecovery] = useState(getRecovery)

  const [digits, setDigits] = useState(Array(6).fill(''))

  const [now, setNow] = useState(() => Date.now())

  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => {
      window.clearInterval(timer)
    }
  }, [])

  const email = recovery?.email

  const resendSeconds = Math.max(
    0,
    Math.ceil(((recovery?.resendAt ?? 0) - now) / 1000),
  )

  const expirySeconds = Math.max(
    0,
    Math.ceil(((recovery?.otpExpiresAt ?? 0) - now) / 1000),
  )

  const otp = digits.join('')

  const complete = digits.every((digit) => /^[0-9]$/.test(digit))

  async function handleVerify(event) {
    event.preventDefault()

    if (busy || !complete) return

    setError('')
    setSuccess('')

    if (Date.now() >= recovery.otpExpiresAt) {
      setError('Your verification code has expired. Please request a new code.')

      return
    }

    setBusy('verify')

    try {
      const response = await authApi.verifyOtp({
        email,
        otp,
      })

      const resetToken = response.data.reset_token

      if (
        typeof resetToken !== 'string' ||
        !/^[a-f0-9]{64}$/.test(resetToken)
      ) {
        throw new Error('Invalid password reset authorization.')
      }

      saveResetAuthorization(
        email,
        resetToken,
        Number(response.data.expires_in) || 300,
      )

      navigate('/reset-password', {
        replace: true,
      })
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setBusy('')
    }
  }

  async function handleResend() {
    if (busy || resendSeconds > 0) return

    setError('')
    setSuccess('')
    setBusy('resend')

    try {
      const response = await authApi.forgotPassword({
        email,
      })

      const updatedRecovery = startRecovery(email, response.data)

      setRecovery(updatedRecovery)
      setDigits(Array(6).fill(''))
      setNow(Date.now())

      setSuccess(
        'If an active account exists, a new verification code has been requested.',
      )
    } catch (error) {
      if (error.response?.status === 429) {
        const retryAfter = Number(
          error.response.data?.retry_after ??
            error.response.headers?.['retry-after'] ??
            60,
        )

        const seconds =
          Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60

        const updatedRecovery = updateResendCooldown(seconds)

        setRecovery(updatedRecovery)
        setNow(Date.now())
      }

      setError(getApiError(error))
    } finally {
      setBusy('')
    }
  }

  function handleChangeEmail() {
    clearRecovery()

    navigate('/forgot-password', {
      replace: true,
    })
  }

  if (!recovery || !email || recovery.resetToken) {
    return <Navigate to="/forgot-password" replace />
  }

  return (
    <AuthLayout
      title="Verify Your Email"
      subtitle="Enter the 6-digit verification code to continue resetting your password."
    >
      <div className="otp-email-box">
        <span>Verification email requested for</span>

        <strong>{email}</strong>

        <button
          type="button"
          className="otp-text-button"
          onClick={handleChangeEmail}
          disabled={Boolean(busy)}
        >
          Change Email
        </button>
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

      <form onSubmit={handleVerify}>
        <div className="otp-field">
          <label>Verification Code</label>

          <OtpInput
            value={digits}
            onChange={setDigits}
            disabled={Boolean(busy)}
          />
        </div>

        <div
          className={`otp-expiry ${expirySeconds === 0 ? 'otp-expired' : ''}`}
        >
          {expirySeconds > 0
            ? `Code expires in ${formatTime(expirySeconds)}`
            : 'Verification code expired'}
        </div>

        <button
          type="submit"
          className="auth-submit"
          disabled={!complete || Boolean(busy) || expirySeconds === 0}
        >
          {busy === 'verify' ? 'Verifying...' : 'Verify Code'}
        </button>
      </form>

      <div className="otp-resend">
        <p>Didn't receive the code?</p>

        <button
          type="button"
          className="otp-text-button"
          disabled={resendSeconds > 0 || Boolean(busy)}
          onClick={handleResend}
        >
          {busy === 'resend'
            ? 'Sending...'
            : resendSeconds > 0
              ? `Resend Code (${formatTime(resendSeconds)})`
              : 'Resend Code'}
        </button>

        <small>Remember to check your spam or junk folder.</small>
      </div>

      <p className="auth-switch">
        <Link to="/login" onClick={clearRecovery}>
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  )
}

export default VerifyOtpPage
