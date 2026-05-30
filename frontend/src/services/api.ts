import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 10000,
});

// Public endpoints that don't require authentication
const PUBLIC_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/refresh'];

// Add JWT access token to requests (from memory, not localStorage!)
api.interceptors.request.use(async (config) => {
  // Skip auth for public endpoints
  const isPublicEndpoint = PUBLIC_ENDPOINTS.some(endpoint => 
    config.url?.includes(endpoint)
  );
  
  if (isPublicEndpoint) {
    return config;
  }
  
  const { auth } = await import('../utils/auth');
  const accessToken = auth.getAccessToken();
  
  // Add access token if available
  // Don't try to refresh here - let response interceptor handle 401s
  if (accessToken) {
    config.headers['Authorization'] = `Bearer ${accessToken}`;
  }
  
  return config;
});

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Skip auto-refresh for public endpoints (login/register failures should just fail)
    const isPublicEndpoint = PUBLIC_ENDPOINTS.some(endpoint => 
      originalRequest.url?.includes(endpoint)
    );
    
    if (isPublicEndpoint) {
      return Promise.reject(error);
    }

    // If access token expired (401) and we haven't retried yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
          // Try to refresh the access token
          const response = await axios.post('/api/v1/auth/refresh', {
            refresh_token: refreshToken,
          });

          const { access_token, refresh_token: new_refresh_token } = response.data;
          const { auth } = await import('../utils/auth');
          
          // Store new tokens (both access and refresh are rotated)
          auth.setAccessToken(access_token);
          
          // Update refresh token if a new one was provided (token rotation)
          if (new_refresh_token) {
            localStorage.setItem('refresh_token', new_refresh_token);
          }

          // Retry original request with new token
          originalRequest.headers['Authorization'] = `Bearer ${access_token}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        const { auth } = await import('../utils/auth');
        auth.clearAuth();
        localStorage.removeItem('refresh_token');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  
  register: (email: string, password: string, name?: string) =>
    api.post('/auth/register', { 
      email, 
      password, 
      first_name: name?.split(' ')[0] || name,
      last_name: name?.split(' ').slice(1).join(' ') || ''
    }),

  logout: () => {
    const refreshToken = localStorage.getItem('refresh_token');
    return api.post('/auth/logout', { refresh_token: refreshToken });
  },

  getCurrentUser: () => api.get('/auth/me'),
};

export const devicesApi = {
  getAll: () => api.get('/devices'),
  
  getById: (id: string) => api.get(`/devices/${id}`),
  
  create: (data: any) => api.post('/devices', data),
  
  update: (id: string, data: any) => api.put(`/devices/${id}`, data),
  
  delete: (id: string) => api.delete(`/devices/${id}`),
  
  getStats: () => api.get('/stats'),

  generateApiKey: (deviceId: string, deviceName: string) =>
    api.post('/api-keys', { name: `${deviceName} (${deviceId})`, expires_in_days: 365 }),
};

export const dataApi = {
  getLatest: (deviceId: string, limit = 100) =>
    api.get(`/data`, { params: { deviceId, limit } }),
  
  getAggregated: (deviceId: string, sensorType: string, startTime: string, endTime: string) =>
    api.get(`/aggregated`, { params: { deviceId, sensorType, startTime, endTime } }),
  
  getDeviceStats: (deviceId: string) =>
    api.get(`/devices/${deviceId}/stats`),
};

export const analyticsApi = {
  getAnomalies: (deviceId: string, sensorType: string, days = 7) =>
    api.get(`/analytics/anomalies/${deviceId}/${sensorType}`, { params: { days } }),
  
  getPredictions: (deviceId: string, sensorType: string, historyDays = 30) =>
    api.get(`/analytics/predictions/${deviceId}/${sensorType}`, { params: { history_days: historyDays } }),
  
  getStatistics: (deviceId: string, days = 7) =>
    api.get(`/analytics/statistics/${deviceId}`, { params: { days } }),
  
  getReport: (deviceId: string, days = 7) =>
    api.get(`/analytics/report/${deviceId}`, { params: { days } }),
};

export const alertsApi = {
  getRules: () => api.get('/alerts/rules'),
  
  createRule: (data: any) => api.post('/alerts/rules', data),
  
  updateRule: (id: string, data: any) => api.put(`/alerts/rules/${id}`, data),
  
  deleteRule: (id: string) => api.delete(`/alerts/rules/${id}`),
  
  getAlerts: (limit = 100) => api.get('/alerts', { params: { limit } }),
  
  acknowledgeAlert: (id: string) => api.post(`/alerts/${id}/acknowledge`),
};

export default api;
