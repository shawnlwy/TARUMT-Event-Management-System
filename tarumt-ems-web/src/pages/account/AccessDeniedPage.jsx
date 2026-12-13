/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { Link } from 'react-router-dom'

function AccessDeniedPage() {
  return (
    <main className="error-page">
      <div className="error-page-code">403</div>

      <h1>Access Denied</h1>

      <p>You do not have permission to access this page.</p>

      <Link to="/profile" className="account-button error-page-link">
        Back to My Profile
      </Link>
    </main>
  )
}

export default AccessDeniedPage
