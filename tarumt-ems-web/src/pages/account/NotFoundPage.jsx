/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { Link } from 'react-router-dom'

function NotFoundPage() {
  return (
    <main className="error-page">
      <div className="error-page-code">404</div>

      <h1>Page Not Found</h1>

      <p>The page you are looking for does not exist or may have been moved.</p>

      <Link to="/" className="account-button error-page-link">
        Back to Home
      </Link>
    </main>
  )
}

export default NotFoundPage
