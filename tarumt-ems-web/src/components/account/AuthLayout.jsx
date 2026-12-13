/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import '../../styles/auth.css'

function AuthLayout({ title, subtitle, children, variant }) {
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

export default AuthLayout
