import axios from 'axios';
import { ElMessage } from 'element-plus';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

// Request interceptor — attach token
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor — handle 401
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// === Auth API ===
export const authApi = {
  sendCode: (phone) => api.post('/auth/send-code', { phone }),
  login: (phone, code) => api.post('/auth/login', { phone, code }),
  me: () => api.get('/auth/me'),
};

// === Chat API ===
export const chatApi = {
  getConversations: () => api.get('/chat/conversations'),
  createConversation: (data) => api.post('/chat/conversations', data),
  getMessages: (id) => api.get(`/chat/conversations/${id}/messages`),
  deleteConversation: (id) => api.delete(`/chat/conversations/${id}`),
  // SSE — returns raw fetch for streaming
  sendMessage: (conversationId, message, token) => {
    return fetch(`/api/chat/conversations/${conversationId}/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ message }),
    });
  },
};

// === Plans API ===
export const plansApi = {
  getPlans: () => api.get('/plans'),
  getUserPlans: () => api.get('/plans/user/plans'),
  getTransactions: () => api.get('/plans/user/transactions'),
  getRechargeRecords: () => api.get('/plans/user/recharge-records'),
};

// === Admin API ===
export const adminApi = {
  getUsers: (params) => api.get('/admin/users', { params }),
  recharge: (data) => api.post('/admin/recharge', data),
  getStatistics: () => api.get('/admin/statistics'),
};

export default api;
