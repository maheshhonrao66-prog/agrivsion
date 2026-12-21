const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const axios = require('axios');

const config = require('./config');
const db = require('./db');
const cacheService = require('./services/cacheService');
const swaggerSpec = require('./swagger');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const farmRoutes = require('./routes/farmRoutes');
const aiRoutes = require('./routes/aiRoutes');
const notificationController = require('./controllers/notificationController');
const { authenticateToken } = require('./middleware/auth');

const app = express();

// Behind Render / Vercel / any reverse proxy the client IP is in X-Forwarded-For.
if (config.trustProxy) {
  const tp = /^\d+$/.test(String(config.trustProxy)) ? Number(config.trustProxy) : config.trustProxy;
  app.set('trust proxy', tp);
}

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

const localDevOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
// The AgriVision Android app's start screen (Capacitor WebView) checks the server from these origins.
const nativeAppOrigins = ['https://localhost', 'capacitor://localhost'];
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // curl / server-to-server
    const allowed = config.corsOrigins.includes('*')
      || config.corsOrigins.includes(origin)
      || nativeAppOrigins.includes(origin)
      || (!config.isProduction && localDevOrigin.test(origin))
      || (config.corsOriginRegex && config.corsOriginRegex.test(origin));
    return callback(null, Boolean(allowed));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,
  message: { success: false, error: 'Too many requests from this IP. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', limiter);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (config.env !== 'test') {
  app.use(morgan(config.isProduction ? 'combined' : 'dev'));
}

// Uploaded imagery. Files are stored with an extension derived from their real content type.
app.use('/uploads', express.static(config.storage.uploadDir, {
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'");
  },
}));

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'AgriVision Backend API',
    version: '2.0.0',
  });
});

app.get('/api/health', async (req, res) => {
  let dbStatus;
  try {
    await db.query('SELECT 1');
    dbStatus = db.getDriver() === 'pg' ? 'connected (PostgreSQL)' : 'connected (embedded PGlite)';
  } catch {
    dbStatus = 'unavailable';
  }

  let mlServiceStatus = 'offline';
  let mlModels = null;
  try {
    const mlHealth = await axios.get(`${config.mlServiceUrl}/health`, { timeout: 3000 });
    mlModels = mlHealth.data?.models_status || mlHealth.data?.models || null;
    mlServiceStatus = mlHealth.data?.status === 'degraded' ? 'degraded' : 'connected';
  } catch {
    mlServiceStatus = 'offline';
  }

  res.json({
    status: dbStatus === 'unavailable' || mlServiceStatus !== 'connected' ? 'degraded' : 'healthy',
    timestamp: new Date().toISOString(),
    components: {
      api: 'healthy',
      database: dbStatus,
      mlService: mlServiceStatus,
      mlModels,
      cache: cacheService.isRedisReady ? 'Redis' : 'in-memory',
      marketData: config.market.dataGovApiKey ? 'Agmarknet (data.gov.in) configured' : 'not configured (set DATA_GOV_IN_API_KEY)',
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/farms', farmRoutes);
app.use('/api/ai', aiRoutes);

app.get('/api/notifications', authenticateToken, notificationController.getNotifications);
app.put('/api/notifications/:id/read', authenticateToken, notificationController.markAsRead);

// Serve the frontend build when it is co-located (single-host deployments).
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/health')) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
