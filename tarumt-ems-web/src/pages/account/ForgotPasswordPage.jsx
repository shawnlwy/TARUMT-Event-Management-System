/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useState } from 'react'

import { Link, useNavigate } from 'react-router-dom'

import AuthLayout from '../../components/account/AuthLayout'
import { authApi } from '../../api/authApi'
import { getApiError } from '../../utils/apiError'
import { startRecovery } from '../../utils/passwordRecovery'

function ForgotPasswordPage() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()

    if (loading) return

    setError('')
    setLoading(true)

    const normalizedEmail = email.trim().toLowerCase()

    try {
      const response = await authApi.forgotPassword({
        email: normalizedEmail,
      })

      startRecovery(normalizedEmail, response.data)

      navigate('/verify-otp', {
        replace: true,
      })
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Forgot Password?"
      subtitle="Enter your registered email address to receive a verification code."
    >
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>

          <input
            id="email"
            name="email"
            type="email"
            value={email}
            placeholder="e.g. student@gmail.com"
            autoComplete="email"
            maxLength={150}
            required
            disabled={loading}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div className="recovery-notice">
          A 6-digit verification code will be sent to your email if an active
          account exists.
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? 'Sending Code...' : 'Send Verification Code'}
        </button>
      </form>

      <p className="auth-switch">
        Remember your password? <Link to="/login">Sign In</Link>
      </p>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
