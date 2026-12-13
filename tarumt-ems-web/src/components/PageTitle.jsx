/**
 * Contributors: LIM WEI YANG, TAN LI JUN
 * Type: Shared / integrated
 */

import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { pendingModules } from '../lib/emsModules'

const pageTitles = {
  '/login': 'Sign In',
  '/register': 'Create Account',
  '/forgot-password': 'Forgot Password',
  '/verify-otp': 'Verify Email',
  '/reset-password': 'Reset Password',
  '/dashboard': 'Dashboard',
  '/admin/dashboard': 'Admin Dashboard',
  ...Object.fromEntries(pendingModules.map(({ path, title }) => [path, title])),
  '/profile': 'My Profile',
  '/change-password': 'Security',
  '/admin/users': 'User Management',
  '/admin/audit-logs': 'Audit Log',
  '/403': 'Access Denied',
}

function PageTitle() {
  const { pathname } = useLocation()

  useEffect(() => {
    const title =
      pathname === '/' ? '' : pageTitles[pathname] || 'Page Not Found'

    document.title = title ? `${title} | TAR UMT EMS` : 'TAR UMT EMS'
  }, [pathname])

  return null
}

export default PageTitle
