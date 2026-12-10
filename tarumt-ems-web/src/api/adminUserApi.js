import api from './axios'

export const adminUserApi = {
  getUsers(search = '', page = 1, filters = {}, signal) {
    return api.get('/admin/users', {
      params: {
        search,
        page,
        role: filters.role || undefined,
        status: filters.status || undefined,
      },
      signal,
    })
  },

  getUser(id) {
    return api.get(`/admin/users/${id}`)
  },

  updateRole(id, role) {
    return api.patch(`/admin/users/${id}/role`, {
      role,
    })
  },

  updateStatus(id, status) {
    return api.patch(`/admin/users/${id}/status`, {
      status,
    })
  },
}
