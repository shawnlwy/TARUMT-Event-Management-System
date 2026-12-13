/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

let recovery = null

export function startRecovery(email, response) {
  const now = Date.now()

  recovery = {
    email,

    otpExpiresAt: now + (Number(response.expires_in) || 300) * 1000,

    resendAt: now + (Number(response.resend_after) || 60) * 1000,

    resetToken: null,

    resetExpiresAt: null,
  }

  return recovery
}

export function getRecovery() {
  return recovery
}

export function updateResendCooldown(seconds) {
  if (!recovery) return null

  recovery = {
    ...recovery,
    resendAt: Date.now() + seconds * 1000,
  }

  return recovery
}

export function saveResetAuthorization(email, token, expiresIn = 300) {
  recovery = {
    email,
    resetToken: token,
    resetExpiresAt: Date.now() + expiresIn * 1000,
  }

  return recovery
}

export function clearRecovery() {
  recovery = null
}
