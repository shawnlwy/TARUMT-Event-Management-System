import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { adminUserApi } from '../../api/adminUserApi'
import EventSummary from '../../components/account/EventSummary'
import { dashboardSections } from '../../lib/emsModules'
import '../../styles/dashboard.css'

const adminMetrics = [
  { label: 'Total Users', load: (signal) => adminUserApi.getUsers('', 1, {}, signal) },
  { label: 'Active Users', load: (signal) => adminUserApi.getUsers('', 1, { status: 'active' }, signal) },
  { label: 'Audit Records', load: (signal) => adminUserApi.getAuditLogs(1, '', signal) },
]

function AdminOverview() {
  const { token } = useAuth()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const key = `${token}:${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    Promise.allSettled(adminMetrics.map(({ load }) => load(controller.signal)))
      .then((responses) => {
        if (controller.signal.aborted) return
        const counts = responses.map((response) => {
          const total = response.status === 'fulfilled' ? response.value.data?.total : null
          return Number.isInteger(total) && total >= 0 ? total : null
        })
        setResult({ key, counts })
      })
    return () => controller.abort()
  }, [key])

  const current = result?.key === key ? result : null
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <h2>Account Overview</h2>
        <p>Current user accounts and recorded account activity.</p>
      </div>
      <div className="dashboard-metrics">
        {adminMetrics.map(({ label }, index) => (
          <div className="event-summary-item" key={label}>
            <strong>{current?.counts[index] ?? '—'}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {!current && <p className="account-hint" role="status">Loading account overview…</p>}
      {current?.counts.includes(null) && (
        <p className="account-hint" role="status">
          Some statistics are unavailable.{' '}
          <button type="button" className="account-button secondary" onClick={() => setAttempt((n) => n + 1)}>Try Again</button>
        </p>
      )}
    </section>
  )
}

function ServiceCard({ title, description, links, pending = false }) {
  return (
    <article className="dashboard-module">
      <div className="dashboard-module-meta">
        <span className={pending ? 'dashboard-pending' : 'status-badge active'}>
          {pending ? 'Pending integration' : 'Available'}
        </span>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <div className="dashboard-links">
        {links.map(({ to, label }) => (
          <Link key={to} className="account-button secondary" to={to}>{label}</Link>
        ))}
      </div>
    </article>
  )
}

export default function DashboardPage() {
  const { user, role } = useAuth()
  const sections = dashboardSections(role)

  return (
    <div className="account-page dashboard-page">
      <div className="account-page-heading">
        <h1 className="dashboard-brand-title"><span>TAR UMT</span> Event Management System</h1>
        <p>{role === 'admin' ? 'Administration' : role === 'organizer' ? 'Organizer Dashboard' : 'Member Dashboard'}</p>
      </div>
      <section className="account-card dashboard-welcome">
        <div>
          <p className="dashboard-greeting">Welcome back,</p>
          <h2 className="dashboard-user-name">{user.full_name}</h2>
          <p>{role === 'admin' ? 'Oversee accounts and campus events.' : role === 'organizer' ? 'Manage your events and stay connected to campus.' : 'Discover campus events and manage your participation.'}</p>
        </div>
        <div className="profile-badges">
          <span className="role-badge">{role}</span>
          <span className={`status-badge ${user.status}`}>{user.status}</span>
        </div>
      </section>
      {role === 'admin' ? <AdminOverview key={user.id} /> : <EventSummary key={user.id} />}
      {sections.map(({ title, cards }) => (
        <section className="account-card" key={title}>
          <div className="account-card-heading">
            <h2>{title}</h2>
          </div>
          <div className="dashboard-module-grid">
            {cards.map((card) => <ServiceCard key={card.title} {...card} />)}
          </div>
        </section>
      ))}
    </div>
  )
}
