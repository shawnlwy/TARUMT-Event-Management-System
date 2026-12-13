/**
 * Contributors: TAN LI JUN
 */

import '../../styles/error-pages.css'

const errors = {
  401: {
    icon: 'lock',
    title: 'Authentication Required',
    description: 'Please sign in to access this page.',
  },
  403: {
    icon: 'shield-lock',
    title: 'Access Denied',
    description: 'You do not have permission to access this page.',
  },
  404: {
    icon: 'file-earmark-x',
    title: 'Page Not Found',
    description: 'The page you are looking for does not exist or may have moved.',
  },
  500: {
    icon: 'exclamation-triangle',
    title: 'Something Went Wrong',
    description: 'We could not display this page. Please try again or return to your home page.',
  },
}

// Works even outside RouterProvider and AuthProvider (ErrorBoundary fallback).
export default function ErrorPage({ status = 500, description, homeHref = '/events' }) {
  const code = errors[status] ? status : 500
  const details = errors[code]

  return (
    <section className="ems-error" aria-labelledby="ems-error-title">
      <div className="ems-error-card">
        <div className="ems-error-icon" aria-hidden="true">
          <i className={`bi bi-${details.icon}`} />
        </div>
        <div className="ems-error-code" aria-label={`Error ${code}`}>{code}</div>
        <h1 id="ems-error-title">{details.title}</h1>
        <p>{description || details.description}</p>
        <div className="ems-error-actions">
          {code === 401 ? (
            <a className="ems-error-primary" href="/login">Sign In</a>
          ) : (
            <a className="ems-error-primary" href={homeHref}>
              <i className="bi bi-house-door" aria-hidden="true" /> Back to Home
            </a>
          )}
          {code === 500 && (
            <button type="button" className="ems-error-secondary" onClick={() => window.location.reload()}>
              <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Try Again
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
