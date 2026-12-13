/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { Link } from 'react-router-dom'

export default function ModulePlaceholderPage({ module }) {
  return (
    <div className="account-page">
      <div className="account-page-heading">
        <h1>{module.title}</h1>
      </div>
      <section className="account-card">
        <div className="account-card-heading">
          <h2>Pending Integration</h2>
          <p>This module is not yet integrated into this version of TAR UMT EMS.</p>
        </div>
        <Link className="account-button secondary" to="/dashboard">Back to Dashboard</Link>
      </section>
    </div>
  )
}
