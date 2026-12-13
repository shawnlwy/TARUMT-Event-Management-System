/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import '../../styles/auth.css'

const logos = import.meta.glob(
  '../../assets/tarumt-ems-logo.{png,jpg,jpeg,webp,svg}',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
)

const logo = Object.values(logos)[0]

function AuthLayout({ title, subtitle, children, variant }) {
  if (variant === 'login' || variant === 'register') {
    return (
      <section className={variant === 'register' ? 'auth-sign-in auth-registration' : 'auth-sign-in'} aria-labelledby="auth-sign-in-title">
        <div className="auth-card">
          <header className="auth-heading">
            <span className="auth-sign-in-mark"><img src="/logo-icon.png" alt="" width="30" height="30" /></span>
            <div>
              <h1 id="auth-sign-in-title">{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
          </header>
          {children}
        </div>
      </section>
    )
  }

  return (
    <main className="auth-page">
      <section className="auth-banner">
        <div className="auth-brand">
          {logo && (
            <img src={logo} alt="TAR UMT EMS Logo" className="auth-logo" />
          )}
        </div>

        <div className="auth-banner-content">
          <h1>
            Connect.
            <br />
            Participate.
            <br />
            Experience.
          </h1>

          <p>
            Discover campus events, manage your registrations and be part of the
            university community.
          </p>
        </div>

        <footer className="auth-footer">
          Tunku Abdul Rahman University of Management and Technology
        </footer>
      </section>

      <section className="auth-content">
        <div className="auth-card">
          <div className="auth-heading">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>

          {children}
        </div>
      </section>
    </main>
  )
}

export default AuthLayout
