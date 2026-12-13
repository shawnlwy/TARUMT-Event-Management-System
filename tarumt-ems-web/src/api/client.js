/**
 * Contributors: CHEE CHUUN MUN, WEE JUN ZE
 * Type: Shared / integrated
 */

import api from './axios'

export const API_BASE = ''

// Existing modules use absolute API paths; account pages use paths relative to /api.
api.interceptors.request.use((config) => {
  if (config.url?.startsWith('/api/')) config.url = config.url.slice(4)
  return config
})

export function getErrorMessage(err, fallback = 'Request failed.') {
  const data = err?.response?.data
  if (data?.errors) {
    const firstKey = Object.keys(data.errors)[0]
    if (firstKey && Array.isArray(data.errors[firstKey]) && data.errors[firstKey][0]) {
      return data.errors[firstKey][0]
    }
  }
  return data?.message || err?.message || fallback
}

export function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function toInputDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default api
