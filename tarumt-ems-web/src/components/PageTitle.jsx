import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const pageTitles = {
  '/login': 'Sign In',
  '/register': 'Create Account',
  '/forgot-password': 'Forgot Password',
  '/verify-otp': 'Verify Email',
  '/reset-password': 'Reset Password',
  '/profile': 'My Profile',
  '/change-password': 'Security',
  '/admin/users': 'User Management',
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
