import api from './axios'

export const profileApi = {
  getProfile() {
    return api.get('/user')
  },

  updateProfile(data) {
    return api.put('/profile', data)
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
