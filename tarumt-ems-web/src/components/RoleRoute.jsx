/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Only shows a page to the roles allowed to use it.
 */

import { Button } from 'react-bootstrap'
import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { homeFor, roleOf } from '../lib/roles'
import EmptyState from './EmptyState'
import PageHeader from './PageHeader'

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
      <>
        <PageHeader title="Not available for your account" />
        <EmptyState action={<Button as={Link} to={homeFor(user)} className="btn-brand">Go to my home page</Button>}>
          {area} is only for {roles.join(', ').replace(/, ([^,]*)$/, ' and $1')} accounts.
          You're signed in as {roleOf(user) ?? 'an unknown role'}.
        </EmptyState>
      </>
    )
  }

  return <Outlet />
}
