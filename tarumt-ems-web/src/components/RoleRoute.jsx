/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Only shows a page to the roles allowed to use it.
 */

import { Outlet } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { roleOf } from '../lib/roles'
import AccessDeniedPage from '../pages/account/AccessDeniedPage'

/**
 * Lets only the given roles into the pages below it. Sits inside
 * ProtectedRoute, so the user is already signed in here. Anyone else sees
 * why they can't use the page and where to go instead — rather than the
 * page loading and failing on its first API call.
 */
export default function RoleRoute({ roles, area }) {
  const { user } = useAuth()

  if (!roles.includes(roleOf(user))) {
    return (
      <AccessDeniedPage
        description={`${area} is only for ${roles.join(', ').replace(/, ([^,]*)$/, ' and $1')} accounts. You're signed in as ${roleOf(user) ?? 'an unknown role'}.`}
      />
    )
  }

  return <Outlet />
}
