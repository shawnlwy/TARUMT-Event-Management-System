/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Axios API client for Module 5 REST endpoints and Inter-Module Web Services.
 */

import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ems_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const feedbackApi = {
  // Auth Helper (Sanctum)
  getDemoUsers: () => api.get('/feedback-auth/demo-users'),
  login: (email, password) => api.post('/feedback-auth/login', { email, password }),
  logout: () => api.post('/feedback-auth/logout'),

  // 1. Feedback Form Management
  listForms: () => api.get('/feedback/forms'),
  getForm: (formId) => api.get(`/feedback/forms/${formId}`),
  createForm: (payload) => api.post('/feedback/forms', payload),
  updateForm: (formId, payload) => api.put(`/feedback/forms/${formId}`, payload),
  toggleFormStatus: (formId) => api.patch(`/feedback/forms/${formId}/toggle-status`),
  deleteForm: (formId) => api.delete(`/feedback/forms/${formId}`),

  // 2. Feedback Question Management
  addQuestion: (formId, payload) => api.post(`/feedback/forms/${formId}/questions`, payload),
  updateQuestion: (questionId, payload) => api.put(`/feedback/questions/${questionId}`, payload),
  reorderQuestions: (formId, orderedIds) =>
    api.put(`/feedback/forms/${formId}/questions/reorder`, { ordered_ids: orderedIds }),
  deleteQuestion: (questionId) => api.delete(`/feedback/questions/${questionId}`),

  // 3, 4, 5. Submission, Rating & Response Management
  submitFeedback: (formId, payload) => api.post(`/feedback/forms/${formId}/submissions`, payload),
  listResponses: (formId, params = {}) => api.get(`/feedback/forms/${formId}/submissions`, { params }),
  mySubmissions: () => api.get('/feedback/my-submissions'),
  deleteSubmission: (submissionId) => api.delete(`/feedback/submissions/${submissionId}`),

  // 6, 7, 8. Analytics, Statistics & Evaluation Reports
  getAnalytics: (formId) => api.get(`/feedback/forms/${formId}/analytics`),
  downloadCsvReport: (formId) =>
    api.get(`/feedback/forms/${formId}/report/csv`, { responseType: 'blob' }),

  // Inter-Module Web Service (Public Event Rating Summary)
  getEventRatingWebService: (eventId) =>
    api.get(`/webservices/events/${eventId}/rating-summary`),
};

export default api;
