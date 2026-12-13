/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import api from './axios'

export const profileApi = {
  getProfile() {
    return api.get('/user')
  },

  updateProfile(data) {
    return api.put('/profile', data)
  },

  getPhoto(signal) {
    return api.get('/profile/photo', { responseType: 'blob', signal })
  },

  getUserPhoto(id, signal) {
    return api.get(`/admin/users/${id}/photo`, { responseType: 'blob', signal })
  },

  uploadPhoto(file) {
    const formData = new FormData()

    formData.append('photo', file)

    return api.post('/profile/photo', formData)
  },

  removePhoto() {
    return api.delete('/profile/photo')
  },
}
