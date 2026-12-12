/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Page title, subtitle and action buttons.
 */

import { Link } from 'react-router-dom'

/**
 * Every page opens the same way: an optional way back, the title (the
 * page's only h1), one line saying what the page is for, and any page-level
 * actions on the right. One component so no page drifts from the others.
 */
export default function PageHeader({ back, title, subtitle, actions, children }) {
  return (
    <header className="page-header">
      {back && (
        <p className="page-back">
          <Link to={back.to}>&larr; {back.label}</Link>
        </p>
      )}
      <div className="page-header-row">
        <div className="page-header-text">
          <h1 className="h3 mb-1">{title}</h1>
          {subtitle && <p className="text-secondary mb-0">{subtitle}</p>}
          {children}
        </div>
        {actions && <div className="page-header-actions">{actions}</div>}
      </div>
    </header>
  )
}
