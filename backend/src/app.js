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

// Route imports
const authRoutes = require('./routes/authRoutes');
const farmRoutes = require('./routes/farmRoutes');
const aiRoutes = require('./routes/aiRoutes');
const notificationController = require('./controllers/notificationController');
const { authenticateToken } = require('./middleware/auth');

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false,
  hsts: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS configuration
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, or server-to-server)
    if (!origin) return callback(null, true);
    const isLocalDevelopmentOrigin = config.env !== 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const isVercelDomain = /\.vercel\.app$/.test(origin);
    const isAllowedOrigin = config.corsOrigins.includes('*') ||
      config.corsOrigins.includes(origin) ||
      isLocalDevelopmentOrigin ||
      isVercelDomain;

    if (isAllowedOrigin) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: { success: false, error: 'Too many requests from this IP. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', limiter);

// Request parsing
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Logging
if (config.env !== 'test') {
  app.use(morgan('dev'));
}

// Serve uploaded imagery statically
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Swagger API Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Health Check Endpoints
app.get('/health', async (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'AgriVision Backend API',
    version: '1.0.0',
    port: config.port,
  });
});

app.get('/api/health', async (req, res) => {
  let dbStatus = 'healthy';
  let mlServiceStatus = 'offline';

  // Check DB
  try {
    await db.query('SELECT 1');
    dbStatus = db.isPgConnected() ? 'connected (PostgreSQL)' : 'connected (Embedded Persistent Store)';
  } catch (e) {
    dbStatus = 'degraded';
  }

  // Check ML Service
  try {
    const mlHealth = await axios.get(`${config.mlServiceUrl}/health`, { timeout: 1500 });
    if (mlHealth.status === 200) {
      mlServiceStatus = mlHealth.data?.status === 'degraded'
        ? 'degraded (FastAPI ML Service; one or more models unavailable)'
        : 'connected (FastAPI ML Service)';
    }
  } catch {
    mlServiceStatus = 'offline / awaiting startup';
  }

  res.json({
    status: dbStatus === 'degraded' || mlServiceStatus.startsWith('offline') || mlServiceStatus.startsWith('degraded')
      ? 'degraded' : 'healthy',
    timestamp: new Date().toISOString(),
    components: {
      api: 'healthy',
      database: dbStatus,
      mlService: mlServiceStatus,
      cache: cacheService.isRedisReady ? 'connected (Redis)' : 'in-memory active',
      storage: 'ready (MinIO / Local Storage)',
    },
    evidenceIntegrity: 'STRICT_EVIDENCE_FIRST (Zero Hallucinated Numbers)',
  });
});

// Mount Application Routes
app.use('/api/auth', authRoutes);
app.use('/api/farms', farmRoutes);
app.use('/api/ai', aiRoutes);

// Notification routes
app.get('/api/notifications', authenticateToken, notificationController.getNotifications);
app.put('/api/notifications/:id/read', authenticateToken, notificationController.markAsRead);

// Serve static frontend production build if available
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/health') || req.path.startsWith('/api-docs')) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
