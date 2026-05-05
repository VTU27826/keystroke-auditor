import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ka_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 globally → redirect to login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('ka_token');
      localStorage.removeItem('ka_user');
      window.location.href = '/login';
      toast.error('Session expired. Please login again.');
    }
    return Promise.reject(error);
  }
);

export default api;

// ── Convenience API methods ──

export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
};

export const dashboardAPI = {
  getStats: () => api.get('/dashboard/stats'),
  getSessions: (params) => api.get('/sessions', { params }),
  getActiveSessions: () => api.get('/sessions/active'),
  getSessionLogs: (sessionId, params) =>
    api.get(`/logs`, { params: { session_id: sessionId, ...params } }),
  getLogs: (params) => api.get('/logs', { params }),
  getOrganizations: () => api.get('/organizations'),
  createOrganization: (data) => api.post('/organizations', data),
  getUsers: () => api.get('/users'),
  createUser: (data) => api.post('/users', data),
  getAlertRules: () => api.get('/alert-rules'),
  createAlertRule: (data) => api.post('/alert-rules', data),
  updateAlertRule: (id, data) => api.put(`/alert-rules/${id}`, data),
  deleteAlertRule: (id) => api.delete(`/alert-rules/${id}`),
};