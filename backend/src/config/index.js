const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  jwtSecret: process.env.JWT_SECRET || 'agrivision_production_jwt_secret_key_2026_secured',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  
  // Database configuration
  database: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/agrivision',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'agrivision',
    ssl: process.env.DB_SSL === 'true',
    maxPool: parseInt(process.env.DB_MAX_POOL, 10) || 20,
  },

  // Redis configuration
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },

  // ML Service
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://localhost:8000',

  // Object Storage / MinIO
  storage: {
    endpoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT, 10) || 9000,
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
    bucket: process.env.MINIO_BUCKET || 'agrivision-uploads',
    uploadDir: path.resolve(__dirname, '../../uploads'),
  },

  // External APIs
  weatherApi: {
    baseUrl: process.env.WEATHER_API_BASE_URL || 'https://api.open-meteo.com/v1',
    historicalUrl: process.env.WEATHER_ARCHIVE_URL || 'https://archive-api.open-meteo.com/v1',
  },

  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 300,
  },

  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000,http://localhost:8080,http://127.0.0.1:5173,http://127.0.0.1:3000,http://127.0.0.1:8080').split(','),
};

if (config.env === 'production') {
  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 32) {
    console.warn('[Security Notice] Production deployment should specify a unique JWT_SECRET of at least 32 characters.');
  }
  if (!process.env.DATABASE_URL) {
    console.warn('[Database Notice] DATABASE_URL is not set; falling back to persistent local storage store.');
  }
}

module.exports = config;
