const config = require('../config');

const MAX_MEMORY_ENTRIES = 2000;

/**
 * Cache: Redis when REDIS_URL is set, otherwise a bounded in-memory map with TTLs.
 */
class CacheService {
  constructor() {
    this.memory = new Map(); // key -> { value, expires }
    this.isRedisReady = false;
    this.redis = null;

    if (config.redis.url) {
      const Redis = require('ioredis');
      this.redis = new Redis(config.redis.url, {
        lazyConnect: true,
        connectTimeout: 3000,
        maxRetriesPerRequest: 1,
        // Back off up to ~30s between reconnects; give up after 20 attempts (memory cache keeps working).
        retryStrategy: (times) => (times > 20 ? null : Math.min(times * 1000, 30000)),
      });
      this.redis.on('ready', () => { this.isRedisReady = true; });
      this.redis.on('error', () => { this.isRedisReady = false; });
      this.redis.on('end', () => { this.isRedisReady = false; });
      this.redis.connect()
        .then(() => console.log('[Cache] Redis connected.'))
        .catch((err) => console.warn(`[Cache] Redis unavailable (${err.message}); using in-memory cache.`));
    }
  }

  async get(key) {
    if (this.isRedisReady) {
      try {
        const val = await this.redis.get(key);
        return val ? JSON.parse(val) : null;
      } catch { /* fall through to memory */ }
    }
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expires && Date.now() > entry.expires) {
      this.memory.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key, value, ttlSeconds = 300) {
    if (this.isRedisReady) {
      try {
        await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
        return;
      } catch { /* fall through to memory */ }
    }
    if (this.memory.size >= MAX_MEMORY_ENTRIES) {
      this.memory.delete(this.memory.keys().next().value); // evict oldest insertion
    }
    this.memory.set(key, { value, expires: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null });
  }

  async del(key) {
    if (this.isRedisReady) {
      try { await this.redis.del(key); } catch { /* ignore */ }
    }
    this.memory.delete(key);
  }
}

module.exports = new CacheService();
