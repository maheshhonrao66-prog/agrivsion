import axios from 'axios';

// Support deployed cloud backend (e.g. https://agrivision-backend.onrender.com) or local dev proxy
const envApiUrl = import.meta.env.VITE_API_URL;
const baseURL = envApiUrl
  ? `${envApiUrl.replace(/\/+$/, '')}${envApiUrl.endsWith('/api') ? '' : '/api'}`
  : '/api';

const api = axios.create({
  baseURL,
  // Free cloud hosting sleeps when idle; the first request can take ~1 minute to wake it.
  timeout: 90000,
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
    return Promise.reject(toApiError(error));
  }
);

const FIELD_LABELS = {
  nitrogen: 'soil nitrogen', phosphorus: 'soil phosphorus', potassium: 'soil potassium', ph: 'soil pH',
  temperature: 'temperature', humidity: 'humidity', rainfall: 'rainfall',
};

/**
 * Turns an axios error into an Error whose message is readable, and keeps the
 * structured body: err.status (HTTP), err.data (body), err.analysisStatus
 * (insufficient_data, low_confidence, unsupported_input, service_unavailable).
 */
export function toApiError(error) {
  const data = error.response?.data;
  let message;
  if (!error.response) {
    message = error.code === 'ECONNABORTED'
      ? 'The request timed out. Please try again.'
      : 'Cannot reach the AgriVision server. Check your connection.';
  } else {
    message = data?.message || data?.error || error.message || 'Request failed';
    if (Array.isArray(data?.missing_fields) && data.missing_fields.length) {
      message += ` Missing: ${data.missing_fields.map((f) => FIELD_LABELS[f] || f.replace(/_/g, ' ')).join(', ')}.`;
    }
    if (Array.isArray(data?.details) && data.details.length && !data?.message) {
      message += ` (${data.details.map((d) => `${d.path || d.field || ''}: ${d.message}`).join('; ')})`;
    }
  }
  const err = new Error(message);
  err.status = error.response?.status || 0;
  err.data = data || null;
  err.analysisStatus = data?.status || null;
  return err;
}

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
  deleteFarm: (farmId) => api.delete(`/farms/${farmId}`),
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

export const systemService = {
  getHealth: () => api.get('/health'),
};

export const aiService = {
  recommendCrop: (params) => api.post('/ai/crop-recommendation', params),
  adviseFertilizer: (params) => api.post('/ai/fertilizer-advisor', params),
  scanDisease: (formData) => api.post('/ai/disease-scan', formData),
  scanPest: (formData) => api.post('/ai/pest-scan', formData),
  getPestScans: (farmId) => api.get(`/farms/${farmId}/pest-scans`),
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
  searchPlaces: (q) => api.get('/ai/places', { params: { q } }),
  getMarketObservations: (commodity, state) => api.get('/ai/market/observations', { params: { commodity, state } }),
  getMarketForecast: (commodity) => api.get(`/ai/market/forecast/${commodity}`),
  getMarketStatus: () => api.get('/ai/market/status'),
  refreshMarket: () => api.post('/ai/market/refresh', null, { timeout: 120000 }),
  calculateProfit: (params) => api.post('/ai/profit/calculate', params),
  getProfitHistory: (farmId) => api.get(`/ai/profit/history/${farmId}`),
};

export default api;
