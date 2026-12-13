import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import EventSummary from '../../components/account/EventSummary'
import { dashboardSections } from '../../lib/emsModules'
import '../../styles/dashboard.css'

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
  if (role === 'admin') return <Navigate to="/admin/home" replace />
  if (role === 'organizer') return <Navigate to="/organizer/events" replace />
  const sections = dashboardSections(role)

  return (
    <div className="account-page dashboard-page">
      <div className="account-page-heading">
        <h1 className="dashboard-brand-title"><span>TAR UMT</span> Event Management System</h1>
        <p>Member Dashboard</p>
      </div>
      <section className="account-card dashboard-welcome">
        <div>
          <p className="dashboard-greeting">Welcome back,</p>
          <h2 className="dashboard-user-name">{user.full_name}</h2>
          <p>Discover campus events and manage your participation.</p>
        </div>
        <div className="profile-badges">
          <span className="role-badge">{role}</span>
          <span className={`status-badge ${user.status}`}>{user.status}</span>
        </div>
      </section>
      <EventSummary key={user.id} />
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
