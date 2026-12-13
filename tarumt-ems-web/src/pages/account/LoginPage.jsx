/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import AuthLayout from '../../components/account/AuthLayout'
import PasswordInput from '../../components/account/PasswordInput'
import AdminMfaForm from '../../components/account/AdminMfaForm'
import { getApiError } from '../../utils/apiError'
import { getSessionNotice } from '../../utils/authStorage'
import { useAuth } from '../../context/useAuth'
import { useUi } from '../../context/useUi'
import { ADMIN_DASHBOARD_PATH, homeFor } from '../../lib/roles'

function signInDestination(search, user) {
  const redirect = new URLSearchParams(search).get('redirect')
  if (!redirect?.startsWith('/')) return homeFor(user)

  try {
    const target = new URL(redirect, window.location.origin)
    if (target.origin === window.location.origin && !target.pathname.startsWith('//') && target.pathname !== '/login') {
      return target.pathname + target.search + target.hash
    }
  } catch {
    // Use the account home page for malformed redirect URLs.
  }
  return homeFor(user)
}

function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const { notify } = useUi()

  const [form, setForm] = useState({
    email: '',
    password: '',
    remember_me: false,
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [challenge, setChallenge] = useState(null)

  function handleChange(event) {
    const { name, value, type, checked } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (loading) return

    setError('')
    setLoading(true)

    try {
      const result = await login({
        email: form.email.trim(),
        password: form.password,
        remember_me: form.remember_me,
      })
      if (result.mfa_required === true) {
        setForm((previous) => ({ ...previous, password: '' }))
        setChallenge(result)
        return
      }
      notify('Login Successful')
      navigate(signInDestination(location.search, result.user), { replace: true })
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setLoading(false)
    }
  }

  if (challenge) {
    return (
      <AdminMfaForm
        initialChallenge={challenge}
        email={form.email.trim()}
        onCancel={() => { setChallenge(null); setError('') }}
        onSuccess={() => {
          setChallenge(null)
          notify('Login Successful')
          navigate(ADMIN_DASHBOARD_PATH, { replace: true })
        }}
      />
    )
  }

  return (
    <AuthLayout variant="login" title="Sign In">
      {location.state?.passwordReset && (
        <div className="auth-success" role="status">
          Password reset successfully. Please sign in with your new password.
        </div>
      )}
      {location.state?.passwordChanged && (
        <div className="auth-success" role="status">
          Password changed successfully. Please sign in with your new password.
        </div>
      )}
      {!location.state?.registered &&
        !location.state?.passwordReset &&
        !location.state?.passwordChanged &&
        getSessionNotice() && (
          <div className="auth-error" role="status">
            {getSessionNotice()}
          </div>
        )}
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>

          <input
            id="email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            placeholder="Enter your email"
            autoComplete="username"
            maxLength={150}
            required
          />
        </div>

        <PasswordInput
          id="password"
          label="Password"
          value={form.password}
          onChange={handleChange}
          placeholder="Enter your password"
        />

        <div className="auth-login-options">
          <label className="auth-remember">
            <input
              type="checkbox"
              name="remember_me"
              checked={form.remember_me}
              onChange={handleChange}
              disabled={loading}
            />
            Remember me
          </label>
          <div className="auth-forgot">
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <p className="auth-switch">
        Don't have an account? <Link to="/register">Register</Link>
      </p>
    </AuthLayout>
  )
}

export default LoginPage
