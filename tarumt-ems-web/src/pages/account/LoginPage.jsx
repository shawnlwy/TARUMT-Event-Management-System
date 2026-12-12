import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import AuthLayout from '../../components/account/AuthLayout'
import PasswordInput from '../../components/account/PasswordInput'
import { getApiError } from '../../utils/apiError'
import { getSessionNotice } from '../../utils/authStorage'
import { useAuth } from '../../context/useAuth'
import { useUi } from '../../context/useUi'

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
      await login({
        email: form.email.trim(),
        password: form.password,
        remember_me: form.remember_me,
      })
      notify('Login successful.')
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your EMS account.">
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
