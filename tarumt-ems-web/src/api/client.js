import api from './axios'

export const API_BASE = ''

// Existing modules use absolute API paths; account pages use paths relative to /api.
api.interceptors.request.use((config) => {
  if (config.url?.startsWith('/api/')) config.url = config.url.slice(4)
  return config
})

export default api
