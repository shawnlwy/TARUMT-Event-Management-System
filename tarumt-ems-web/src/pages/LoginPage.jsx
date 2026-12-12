import { useState } from 'react'
import { Alert, Button, Col, Form, Row, Spinner } from 'react-bootstrap'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { homeFor } from '../lib/roles'

export default function LoginPage() {
  const { user, loading, login, lockedMessage } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // Only same-app paths are honoured — never an absolute URL — so a crafted
  // link can't bounce someone off-site after they sign in (open redirect).
  const queryRedirect = new URLSearchParams(location.search).get('redirect')
  const rawTarget = typeof location.state?.from === 'string' ? location.state.from : queryRedirect
  const from =
    typeof rawTarget === 'string' && rawTarget.startsWith('/') && !rawTarget.startsWith('//')
      ? rawTarget
      : null
  const isFeedbackRedirect = Boolean(from && /^\/events\/\d+\/feedback/.test(from))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Already signed in: honour intended destination (e.g. scanned feedback QR), else role home.
  if (!loading && user) return <Navigate to={from ?? homeFor(user)} replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const signedIn = await login(email, password)
      // Back to where they were heading, otherwise their role's home page.
      navigate(from ?? homeFor(signedIn), { replace: true })
    } catch (err) {
      // A suspended/inactive account gets a specific message from the API
      // (see AuthController::login) — show that instead of a generic
      // "wrong password" message, which would be actively misleading here.
      const specificMessage = err.response?.data?.errors?.email?.[0]

      setError(
        specificMessage ??
          (err.response?.status === 422 || err.response?.status === 401
            ? 'Those credentials were not recognised.'
            : 'Could not sign in — please try again.'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Row className="justify-content-center">
      <Col xs={12} sm={9} md={6} lg={4}>
        <div className="text-center mb-4">
          <img src="/logo-icon.png" alt="TAR UMT EMS" width="64" height="64" />
          <h1 className="h3 mt-2 mb-0">Sign in</h1>
        </div>

        <div className="panel">
            {isFeedbackRedirect && (
              <Alert variant="info" className="small">
                <strong>Event Feedback QR Scanned:</strong> Sign in with your TAR UMT account and you will be taken
                directly to this event&apos;s feedback form.
              </Alert>
            )}

            {lockedMessage && (
              <Alert variant="warning" className="small">
                {lockedMessage}
              </Alert>
            )}

            <Alert variant="secondary" className="small">
              <strong>Demo accounts:</strong>
              <ul className="mb-0 mt-1 ps-3">
                <li><strong>Admin:</strong> <code>admin@tarc.edu.com</code> (password: <code>WeiYangTheBest</code>)</li>
                <li><strong>Organizer:</strong> <code>organizer@tarumt.edu.my</code> (password: <code>password</code>)</li>
                <li><strong>Participant (Member):</strong> <code>student3@tarumt.edu.my</code> (password: <code>password</code>)</li>
                <li><strong>Approved Event Staff (Member):</strong> <code>staff@tarumt.edu.my</code> / <code>staff2@tarumt.edu.my</code> (password: <code>password</code>)</li>
              </ul>
            </Alert>

            <Form onSubmit={handleSubmit}>
              <Form.Group className="mb-3" controlId="loginEmail">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </Form.Group>
              <Form.Group className="mb-3" controlId="loginPassword">
                <Form.Label>Password</Form.Label>
                <Form.Control
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </Form.Group>

              {error && (
                <Alert variant="danger" className="py-2">
                  {error}
                </Alert>
              )}

              <Button type="submit" className="w-100 btn-brand" disabled={submitting}>
                {submitting ? (
                  <>
                    <Spinner size="sm" animation="border" className="me-2" />
                    Signing in…
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </Form>
        </div>
      </Col>
    </Row>
  )
}
