/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

export function passwordRules(password) {
  return [
    [
      '8–20 characters',
      [...password].length >= 8 && [...password].length <= 20,
    ],
    ['Uppercase letter', /[A-Z]/.test(password)],
    ['Lowercase letter', /[a-z]/.test(password)],
    ['Number', /[0-9]/.test(password)],
    ['Special character', /[!-/:-@\x5B-\x60{-~]/.test(password)],
  ]
}

export function validNewPassword(password) {
  return (
    passwordRules(password).every(([, passed]) => passed) &&
    !password.includes('\0') &&
    new TextEncoder().encode(password).length <= 72
  )
}
