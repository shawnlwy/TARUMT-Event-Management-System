/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import api from './axios'

export const authApi = {
  register(data) {
    return api.post('/register', data, { timeout: 60000 })
  },

  resendRegistration(data) {
    return api.post('/register/resend', data, { timeout: 60000 })
  },

  verifyRegistration(data) {
    return api.post('/register/verify', data)
  },

  login(data) {
    return api.post('/login', data, { timeout: 60000 })
  },

  resendMfaEmail(data) {
    return api.post('/mfa/email/resend', data, { timeout: 60000 })
  },

  verifyMfaEmail(data) {
    return api.post('/mfa/email/verify', data)
  },

  completeMfa(data) {
    return api.post('/mfa/complete', data)
  },

  logout() {
    return api.post('/logout')
  },

  getCurrentUser() {
    return api.get('/user')
  },

  changePassword(data) {
    return api.post('/password/change', data, { timeout: 60000 })
  },

  resendPasswordChange(data) {
    return api.post('/password/change/resend', data, { timeout: 60000 })
  },

  verifyPasswordChange(data) {
    return api.post('/password/change/verify', data)
  },

  forgotPassword(data) {
    return api.post('/password/forgot', data, { timeout: 60000 })
  },

  verifyOtp(data) {
    return api.post('/password/verify', data)
  },

  resetPassword(data) {
    return api.post('/password/reset', data)
  },
}
