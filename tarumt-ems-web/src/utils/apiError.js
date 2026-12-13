/**
 * Contributors: TAN LI JUN
 */

const fields = {
  email: 'Email address',
  university_id: 'University ID',
  full_name: 'Full name',
  phone: 'Phone number',
  faculty: 'Faculty',
  password: 'Password',
  current_password: 'Current password',
  password_confirmation: 'Password confirmation',
  otp: 'Verification code',
  photo: 'Profile photo',
  token: 'Reset authorization',
  challenge_id: 'Verification request',
  search: 'Search term',
  role: 'Role',
  status: 'Account status',
}

function fieldError(field, messages) {
  const label = fields[field] || 'Submitted information'
  const text = Array.isArray(messages)
    ? messages.join(' ')
    : String(messages ?? '')

  if (/already been taken/i.test(text)) return `${label} is already in use.`
  if (/required/i.test(text)) return `${label} is required.`
  if (/match|confirmation/i.test(text)) return `${label} does not match.`
  if (field === 'current_password' && /incorrect/i.test(text))
    return 'Your current password is incorrect.'
  if (field === 'password' && /uppercase|lowercase|symbol/i.test(text))
    return 'Use uppercase and lowercase letters, a number and a symbol.'
  if (field === 'password' && /different/i.test(text))
    return 'New password must be different from your current password.'
  if (field === 'password')
    return 'Choose a valid password with 8–20 characters (maximum 72 bytes).'
  if (field === 'otp') return 'Enter a valid 6-digit verification code.'
  if (field === 'photo')
    return 'Choose a valid JPG, PNG or WebP photo up to 2 MB and 4096 × 4096 pixels.'
  if (field === 'email') return 'Enter a valid email address.'
  return `Please check your ${label.toLowerCase()}.`
}

export function getApiError(error) {
  if (['ECONNABORTED', 'ETIMEDOUT'].includes(error?.code))
    return 'The request is taking too long. Please try again shortly.'
  if (
    error?.message ===
    'Browser cookies are unavailable. Enable cookies and sign in again.'
  )
    return error.message
  if (!error?.response)
    return 'Unable to connect to the server. Please try again.'

  const { status, data } = error.response
  const path = error.config?.url

  if (status === 422) {
    if (data?.errors && typeof data.errors === 'object') {
      return Object.entries(data.errors)
        .map(([field, messages]) => fieldError(field, messages))
        .join('\n')
    }
    if (
      ['/register', '/register/verify', '/register/resend'].includes(path) &&
      data?.message === 'Email or University ID already exists.'
    )
      return 'Email address or University ID is already in use.'
    if (path === '/register/verify' || path === '/register/resend')
      return 'The verification code or registration request is invalid or expired. Try again or start registration again.'
    if (
      path === '/password/change/verify' ||
      path === '/password/change/resend'
    )
      return 'The verification code or request is invalid or expired. Try again or request a new code.'
    if (path === '/password/verify')
      return 'The verification code is incorrect or expired. Try again or request a new code.'
    if (path === '/password/reset')
      return 'Your password reset authorization is invalid or expired. Request a new code.'
    return 'Please check the information you entered and try again.'
  }

  if (status === 401)
    return path === '/login'
      ? 'Incorrect email or password.'
      : 'Your session has expired. Please sign in again.'
  if (status === 403) {
    if (data?.message === 'Browser origin is not allowed.')
      return 'This browser address is not allowed. Open the correct EMS website or contact an administrator.'
    if (data?.message === 'Your account is not active.')
      return 'This account is not active. Please contact an administrator.'
    return 'You do not have permission to perform this action.'
  }
  if (status === 404) return 'The requested information could not be found.'
  if (status === 429) {
    const seconds = Number(
      data?.retry_after ?? error.response.headers?.['retry-after'],
    )
    return Number.isFinite(seconds) && seconds > 0
      ? `Too many requests. Please try again in ${Math.ceil(seconds)} seconds.`
      : 'Too many requests. Please try again later.'
  }
  if (
    status === 503 &&
    [
      '/register',
      '/register/resend',
      '/password/change',
      '/password/change/resend',
    ].includes(path)
  )
    return 'We could not send the verification email or complete the request. Please try again later.'
  if (status >= 500)
    return 'The server is temporarily unavailable. Please try again later.'
  return 'Something went wrong. Please try again.'
}
