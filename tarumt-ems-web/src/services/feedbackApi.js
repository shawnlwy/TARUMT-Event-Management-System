/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Module 5 API client reusing the shared Account Management API client (../api/client).
 */

import client from '../api/client';

export const feedbackApi = {
  // 1. Feedback Form Management
  listForms: () => client.get('/api/feedback/forms'),
  getForm: (formId) => client.get(`/api/feedback/forms/${formId}`),
  createForm: async (payload) => {
    return client.post('/api/feedback/forms', payload);
  },
  updateForm: async (formId, payload) => {
    return client.put(`/api/feedback/forms/${formId}`, payload);
  },
  toggleFormStatus: async (formId) => {
    return client.patch(`/api/feedback/forms/${formId}/toggle-status`);
  },
  getFormQrCode: (formId) => client.get(`/api/feedback/forms/${formId}/qr-code`),
  updateReflectionNotes: async (formId, reflectionNotes) => {
    return client.patch(`/api/feedback/forms/${formId}/reflection`, {
      reflection_notes: reflectionNotes,
    });
  },
  sendPendingReminders: async (formId) => {
    return client.post(`/api/feedback/forms/${formId}/send-reminders`);
  },
  deleteForm: async (formId) => {
    return client.delete(`/api/feedback/forms/${formId}`);
  },

  // 2. Feedback Question Management
  addQuestion: async (formId, payload) => {
    return client.post(`/api/feedback/forms/${formId}/questions`, payload);
  },
  updateQuestion: async (questionId, payload) => {
    return client.put(`/api/feedback/questions/${questionId}`, payload);
  },
  reorderQuestions: async (formId, orderedIds) => {
    return client.put(`/api/feedback/forms/${formId}/questions/reorder`, { ordered_ids: orderedIds });
  },
  syncOrganizerDefaults: async (formId) => {
    return client.post(`/api/feedback/forms/${formId}/sync-organizer-defaults`);
  },
  deleteQuestion: async (questionId) => {
    return client.delete(`/api/feedback/questions/${questionId}`);
  },

  // 3, 4, 5. Submission, Rating, Edit Own Feedback & Response Management
  submitFeedback: async (formId, payload) => {
    return client.post(`/api/feedback/forms/${formId}/submissions`, payload);
  },
  updateSubmission: async (submissionId, payload) => {
    return client.put(`/api/feedback/submissions/${submissionId}`, payload);
  },
  listResponses: (formId, params = {}) =>
    client.get(`/api/feedback/forms/${formId}/submissions`, { params }),
  mySubmissions: () => client.get('/api/feedback/my-submissions'),
  deleteSubmission: async (submissionId) => {
    return client.delete(`/api/feedback/submissions/${submissionId}`);
  },

  // 6, 7, 8. Analytics, Statistics & Evaluation Reports
  getAdminOverview: () => client.get('/api/feedback/admin/overview'),
  getAnalytics: (formId) => client.get(`/api/feedback/forms/${formId}/analytics`),
  downloadCsvReport: (formId) =>
    client.get(`/api/feedback/forms/${formId}/report/csv`, { responseType: 'blob' }),

  // Inter-Module Web Service (Public Event Rating Summary)
  getEventRatingWebService: (eventId) =>
    client.get(`/api/webservices/events/${eventId}/rating-summary`),
};

export default feedbackApi;
