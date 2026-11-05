import axios from 'axios';

// Support deployed cloud backend (e.g. https://agrivision-backend.onrender.com) or local dev proxy
const envApiUrl = import.meta.env.VITE_API_URL;
const baseURL = envApiUrl
  ? `${envApiUrl.replace(/\/+$/, '')}${envApiUrl.endsWith('/api') ? '' : '/api'}`
  : '/api';

const api = axios.create({
  baseURL,
  timeout: 30000,
});

// Interceptor to inject JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('agrivision_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Interceptor for responses and auth error handling
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear token if expired
      localStorage.removeItem('agrivision_token');
      localStorage.removeItem('agrivision_user');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    const errorMsg = error.response?.data?.error || error.response?.data?.message || error.message || 'Network request failed';
    return Promise.reject(new Error(errorMsg));
  }
);

export const authService = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
};

export const farmService = {
  getFarms: () => api.get('/farms'),
  getFarm: (farmId) => api.get(`/farms/${farmId}`),
  createFarm: (farmData) => api.post('/farms', farmData),
  updateFarm: (farmId, farmData) => api.put(`/farms/${farmId}`, farmData),
  getFarmContext: (farmId) => api.get(`/farms/${farmId}/context`),
  addSoilRecord: (farmId, soilData) => api.post(`/farms/${farmId}/soil`, soilData),
  getSoilRecords: (farmId) => api.get(`/farms/${farmId}/soil`),
  addCropCycle: (farmId, cycleData) => api.post(`/farms/${farmId}/crop-cycles`, cycleData),
  getCropCycles: (farmId) => api.get(`/farms/${farmId}/crop-cycles`),
  updateCropCycle: (farmId, cycleId, cycleData) => api.put(`/farms/${farmId}/crop-cycles/${cycleId}`, cycleData),
  addFertilizerApp: (farmId, fertData) => api.post(`/farms/${farmId}/fertilizers`, fertData),
  getFertilizerApps: (farmId) => api.get(`/farms/${farmId}/fertilizers`),
  getTasks: (farmId) => api.get(`/farms/${farmId}/tasks`),
  createTask: (farmId, taskData) => api.post(`/farms/${farmId}/tasks`, taskData),
  generateCalendarTasks: (farmId) => api.post(`/farms/${farmId}/tasks/generate`),
  updateTask: (farmId, taskId, taskData) => api.put(`/farms/${farmId}/tasks/${taskId}`, taskData),
  deleteTask: (farmId, taskId) => api.delete(`/farms/${farmId}/tasks/${taskId}`),
  getReports: (farmId) => api.get(`/farms/${farmId}/reports`),
  saveReport: (farmId, reportData) => api.post(`/farms/${farmId}/reports`, reportData),
  recordOutcome: (farmId, outcomeData) => api.post(`/farms/${farmId}/outcome`, outcomeData),
};

export const aiService = {
  recommendCrop: (params) => api.post('/ai/crop-recommendation', params),
  adviseFertilizer: (params) => api.post('/ai/fertilizer-advisor', params),
  scanDisease: (formData) => api.post('/ai/disease-scan', formData),
  scanPest: (formData) => api.post('/ai/pest-scan', formData),
  scanWeed: (formData) => api.post('/ai/weed-scan', formData),
  universalScan: (formData) => api.post('/ai/universal-scan', formData),
  predictYield: (params) => api.post('/ai/yield-prediction', params),
  predictHarvest: (params) => api.post('/ai/harvest-prediction', params),
  getCopilot: (farmId) => api.get(`/ai/copilot/${farmId}`),
  consultAssistant: (formData) => api.post('/ai/consultation', formData),
  getConsultationHistory: (farmId) => api.get(`/ai/consultation/history/${farmId}`),
  getModelRegistry: () => api.get('/ai/models'),
  getAdminOverview: () => api.get('/ai/admin/overview'),
  getWeather: (farmIdOrParams, queryParams = {}) => {
    if (typeof farmIdOrParams === 'string') {
      return api.get(`/ai/weather/${farmIdOrParams}`, { params: queryParams });
    }
    return api.get('/ai/weather', { params: farmIdOrParams || queryParams });
  },
  getMarketObservations: (commodity, state) => api.get('/ai/market/observations', { params: { commodity, state } }),
  getMarketForecast: (commodity) => api.get(`/ai/market/forecast/${commodity}`),
  calculateProfit: (params) => api.post('/ai/profit/calculate', params),
  getProfitHistory: (farmId) => api.get(`/ai/profit/history/${farmId}`),
};

export const notificationService = {
  getNotifications: () => api.get('/notifications'),
  markAsRead: (id) => api.put(`/notifications/${id}/read`),
};

export default api;
