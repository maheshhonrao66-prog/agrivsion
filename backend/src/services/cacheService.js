const Redis = require('ioredis');
const config = require('../config');

class CacheService {
  constructor() {
    this.memoryCache = new Map();
    this.memoryTtl = new Map();
    this.isRedisReady = false;

    try {
      this.redis = new Redis(config.redis.url, {
        retryStrategy: () => false, // Don't spam retries if redis is not running
        connectTimeout: 1000,
        lazyConnect: true,
      });

      this.redis.connect().then(() => {
        this.isRedisReady = true;
        console.log('[Cache] Redis connected successfully.');
      }).catch(() => {
        this.isRedisReady = false;
        console.log('[Cache] Redis not available, using in-memory high performance cache.');
      });

      this.redis.on('error', () => {
        this.isRedisReady = false;
      });
    } catch {
      this.isRedisReady = false;
    }
  }

  async get(key) {
    if (this.isRedisReady) {
      try {
        const val = await this.redis.get(key);
        return val ? JSON.parse(val) : null;
      } catch {
        // Fallback to memory
      }
    }

    // Memory cache
    const now = Date.now();
    const expiry = this.memoryTtl.get(key);
    if (expiry && now > expiry) {
      this.memoryCache.delete(key);
      this.memoryTtl.delete(key);
      return null;
    }
    return this.memoryCache.has(key) ? this.memoryCache.get(key) : null;
  }

  async set(key, value, ttlSeconds = 300) {
    if (this.isRedisReady) {
      try {
        await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
        return;
      } catch {
        // Fallback to memory
      }
    }

    this.memoryCache.set(key, value);
    if (ttlSeconds > 0) {
      this.memoryTtl.set(key, Date.now() + ttlSeconds * 1000);
    }
  }

  async del(key) {
    if (this.isRedisReady) {
      try {
        await this.redis.del(key);
      } catch {}
    }
    this.memoryCache.delete(key);
    this.memoryTtl.delete(key);
  }
}

module.exports = new CacheService();
