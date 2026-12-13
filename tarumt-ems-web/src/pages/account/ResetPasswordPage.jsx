/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useState } from 'react'

import { Link, Navigate, useNavigate } from 'react-router-dom'

import AuthLayout from '../../components/account/AuthLayout'
import PasswordInput from '../../components/account/PasswordInput'

import { validNewPassword } from '../../utils/passwordPolicy'
import { authApi } from '../../api/authApi'
import { getApiError } from '../../utils/apiError'
import { removeToken } from '../../utils/authStorage'

import { getRecovery, clearRecovery } from '../../utils/passwordRecovery'

function ResetPasswordPage() {
  const navigate = useNavigate()

  const [recovery] = useState(getRecovery)

  const [form, setForm] = useState({
    password: '',
    password_confirmation: '',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [authorizationExpired, setAuthorizationExpired] = useState(
    () => !recovery?.resetExpiresAt || Date.now() >= recovery.resetExpiresAt,
  )

  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (loading) return

    setError('')

    if (Date.now() >= recovery.resetExpiresAt) {
      setAuthorizationExpired(true)

      clearRecovery()

      return
    }

    if (!validNewPassword(form.password)) {
      setError(
        'Use 8–20 characters, including uppercase, lowercase, a number and a symbol (maximum 72 bytes).',
      )
      return
    }

    if (form.password !== form.password_confirmation) {
      setError('The passwords do not match.')

      return
    }

    setLoading(true)

    try {
      await authApi.resetPassword({
        email: recovery.email,

        token: recovery.resetToken,

        password: form.password,

        password_confirmation: form.password_confirmation,
      })

      clearRecovery()

      removeToken()

      navigate('/login', {
        replace: true,

        state: {
          passwordReset: true,
        },
      })
    } catch (error) {
      const response = error.response

      if (response?.status === 422 && !response.data?.errors) {
        clearRecovery()

        setAuthorizationExpired(true)

        return
      }

      setError(getApiError(error))
    } finally {
      setLoading(false)
    }
  }

  if (!recovery?.email || !recovery?.resetToken) {
    return <Navigate to="/forgot-password" replace />
  }

  if (authorizationExpired) {
    return (
      <AuthLayout
        title="Verification Expired"
        subtitle="Your password reset authorization is no longer valid."
      >
        <div className="auth-error">
          Please request a new verification code to continue.
        </div>

        <Link
          to="/forgot-password"
          className="auth-submit auth-link-button"
          onClick={clearRecovery}
        >
          Request New Code
        </Link>

        <p className="auth-switch">
          <Link to="/login" onClick={clearRecovery}>
            Back to Sign In
          </Link>
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Reset Password"
      subtitle="Create a new password for your TAR UMT EMS account."
    >
      <div className="otp-verified-notice">Email verification completed.</div>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>

          <input id="email" type="email" value={recovery.email} readOnly />
        </div>

        <PasswordInput
          id="password"
          label="New Password"
          value={form.password}
          onChange={(event) => updateField('password', event.target.value)}
          placeholder="e.g. Campus@2026"
          autoComplete="new-password"
          minLength={8}
          maxLength={20}
          showStrength
          requireStrength
        />

        <PasswordInput
          id="password_confirmation"
          label="Confirm New Password"
          value={form.password_confirmation}
          onChange={(event) =>
            updateField('password_confirmation', event.target.value)
          }
          placeholder="Re-enter your new password"
          autoComplete="new-password"
          minLength={8}
          maxLength={20}
        />

        <div className="recovery-notice">
          Resetting your password will revoke existing login sessions. You will
          need to sign in again.
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? 'Resetting Password...' : 'Reset Password'}
        </button>
      </form>

      <p className="auth-switch">
        <Link to="/login" onClick={clearRecovery}>
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  )
}

export default ResetPasswordPage
