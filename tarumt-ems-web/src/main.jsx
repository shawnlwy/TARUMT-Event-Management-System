/**
 * Contributors: CHEE CHUUN MUN, LIM WEI YANG, TAN LI JUN, WEE JUN ZE
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */

import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import AuthProvider from './context/AuthContext'
import UiProvider from './context/UiProvider'
import ErrorBoundary from './components/ui/ErrorBoundary'
import './styles/account-theme.css'
import './styles/module4.css'
import './styles/app-shell.css'
import { router } from './router'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <UiProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </UiProvider>
    </ErrorBoundary>
  </StrictMode>,
)
