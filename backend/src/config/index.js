const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

function list(value) {
  return (value || '').split(',').map((s) => s.trim()).filter(Boolean);
}

// The ML service URL must include a scheme. Render's `fromService.property: host`
// yields a bare hostname, so normalise it rather than producing invalid URLs.
function normaliseUrl(value, fallback) {
  const raw = (value || fallback || '').trim().replace(/\/+$/, '');
  if (!raw) return raw;
  return /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
}

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET || '';
  if (secret.length >= 32) return secret;
  if (isProduction) {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
  }
  if (secret) {
    console.warn('[Security] JWT_SECRET is shorter than 32 characters; use a longer secret.');
    return secret;
  }
  // Development only: a per-process random secret (tokens reset on restart).
  console.warn('[Security] JWT_SECRET not set; using a random development secret. Logins will reset on restart.');
  return crypto.randomBytes(48).toString('hex');
}

const config = {
  env,
  isProduction,
  port: parseInt(process.env.PORT, 10) || 5000,
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Comma-separated emails that are granted the admin role at registration / startup.
  adminEmails: list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
  trustProxy: process.env.TRUST_PROXY !== undefined ? process.env.TRUST_PROXY : (isProduction ? '1' : 'loopback'),

  database: {
    // Leave DATABASE_URL empty to use the embedded PostgreSQL (PGlite) store in LOCAL_DB_DIR.
    url: (process.env.DATABASE_URL || '').trim(),
    ssl: process.env.DB_SSL === 'true',
    maxPool: parseInt(process.env.DB_MAX_POOL, 10) || 10,
    localDir: process.env.LOCAL_DB_DIR
      ? path.resolve(process.env.LOCAL_DB_DIR)
      : path.resolve(__dirname, '../../data/pglite'),
    // In production, refuse to silently fall back to a local store if DATABASE_URL fails.
    allowLocalFallback: process.env.ALLOW_LOCAL_DB === 'true' || !isProduction,
  },

  redis: {
    url: (process.env.REDIS_URL || '').trim(),
  },

  mlServiceUrl: normaliseUrl(process.env.ML_SERVICE_URL, 'http://localhost:8000'),
  mlServiceToken: (process.env.ML_SERVICE_TOKEN || '').trim(),
  mlTimeouts: {
    json: parseInt(process.env.ML_TIMEOUT_MS, 10) || 20000,
    image: parseInt(process.env.ML_IMAGE_TIMEOUT_MS, 10) || 45000,
  },

  storage: {
    uploadDir: process.env.UPLOAD_DIR
      ? path.resolve(process.env.UPLOAD_DIR)
      : path.resolve(__dirname, '../../uploads'),
    maxFileBytes: 10 * 1024 * 1024,
  },

  weatherApi: {
    baseUrl: process.env.WEATHER_API_BASE_URL || 'https://api.open-meteo.com/v1',
    archiveUrl: process.env.WEATHER_ARCHIVE_URL || 'https://archive-api.open-meteo.com/v1',
  },

  market: {
    // data.gov.in API key for the Agmarknet "current daily price" dataset.
    dataGovApiKey: (process.env.DATA_GOV_IN_API_KEY || '').trim(),
    resourceId: process.env.AGMARKNET_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070',
    // Historical "Variety-wise Daily Market Prices" dataset, used to fill past days for price trends.
    historyResourceId: process.env.AGMARKNET_HISTORY_RESOURCE_ID || '35985678-0d79-46b4-9ed6-6f13308a1d24',
    // How often to ask data.gov.in whether new mandi prices were published (cheap 1-record call).
    checkMinutes: Math.max(5, parseInt(process.env.MARKET_CHECK_MINUTES, 10) || 15),
  },

  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 600,
    authMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 20,
  },

  corsOrigins: list(process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173'),
  // Optional regex for preview deployments, e.g. ^https://agrivision-[a-z0-9-]+\.vercel\.app$
  corsOriginRegex: process.env.CORS_ORIGIN_REGEX ? new RegExp(process.env.CORS_ORIGIN_REGEX) : null,

  llm: {
    geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || null,
    openAiApiKey: process.env.OPENAI_API_KEY || process.env.LLM_API_KEY || null,
    baseUrl: process.env.LLM_BASE_URL || null,
    model: process.env.LLM_MODEL || null,
    timeoutMs: parseInt(process.env.LLM_TIMEOUT_MS, 10) || 12000,
  },
};

if (config.corsOrigins.includes('*')) {
  console.warn('[Security] CORS_ORIGIN contains "*"; any website can call this API from a browser.');
}

module.exports = config;
