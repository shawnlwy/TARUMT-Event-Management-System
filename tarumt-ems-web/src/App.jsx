import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import AuthProvider from './context/AuthContext'

import ProtectedRoute from './routes/ProtectedRoute'
import GuestRoute from './routes/GuestRoute'
import RoleRoute from './routes/RoleRoute'

import LoginPage from './pages/account/LoginPage'
import RegisterPage from './pages/account/RegisterPage'

import ForgotPasswordPage from './pages/account/ForgotPasswordPage'
import VerifyOtpPage from './pages/account/VerifyOtpPage'
import ResetPasswordPage from './pages/account/ResetPasswordPage'

import DashboardPage from './pages/account/DashboardPage'
import ModulePlaceholderPage from './pages/account/ModulePlaceholderPage'
import { pendingModules } from './lib/emsModules'
import ProfilePage from './pages/account/ProfilePage'
import ChangePasswordPage from './pages/account/ChangePasswordPage'
import AdminUsersPage from './pages/account/AdminUsersPage'
import AccountAuditLogsPage from './pages/account/AccountAuditLogsPage'

import AccessDeniedPage from './pages/account/AccessDeniedPage'
import NotFoundPage from './pages/account/NotFoundPage'

import PageTitle from './components/PageTitle'
import AccountLayout from './layouts/AccountLayout'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PageTitle />

        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />

          {/* Guest Routes */}

          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />

            <Route path="/register" element={<RegisterPage />} />

            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            <Route path="/verify-otp" element={<VerifyOtpPage />} />

            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>

          {/* Protected Routes */}

          <Route element={<ProtectedRoute />}>
            <Route element={<AccountLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              {pendingModules.map((module) => (
                <Route key={module.path} path={module.path} element={<ModulePlaceholderPage module={module} />} />
              ))}

              <Route path="/change-password" element={<ChangePasswordPage />} />

              {/* Admin Routes */}

              <Route element={<RoleRoute allowedRoles={['admin']} />}>
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/audit-logs" element={<AccountAuditLogsPage />} />
              </Route>

              <Route path="/403" element={<AccessDeniedPage />} />
            </Route>
          </Route>


          {/* Not Found */}

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
