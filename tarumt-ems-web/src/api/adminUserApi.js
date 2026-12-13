/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import api from './axios'

export const adminUserApi = {
  getUsers(search = '', page = 1, filters = {}, signal) {
    return api.get('/admin/users', {
      params: {
        search,
        name: filters.name || undefined,
        email: filters.email || undefined,
        university_id: filters.university_id || undefined,
        page,
        role: filters.role || undefined,
        status: filters.status || undefined,
        sort: filters.sort || undefined,
      },
      signal,
    })
  },

  getAuditLogs(page = 1, action = '', signal, sort = {}) {
    return api.get('/admin/audit-logs', {
      params: { page, action: action || undefined, sort: sort.field, direction: sort.direction },
      signal,
    })
  },

  createUser(data) {
    return api.post('/admin/users', data)
  },

  updateUser(id, data) {
    return api.patch(`/admin/users/${id}`, data)
  },

  archiveUser(id) {
    return api.patch(`/admin/users/${id}/archive`)
  },

  restoreUser(id) {
    return api.patch(`/admin/users/${id}/restore`)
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
