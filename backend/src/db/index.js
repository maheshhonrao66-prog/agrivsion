const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
const config = require('../config');

/**
 * Database layer.
 *
 * - DATABASE_URL set  -> node-postgres pool (Supabase / Neon / Render / local Postgres).
 * - DATABASE_URL empty -> PGlite, a real PostgreSQL engine compiled to WASM, persisted to
 *   config.database.localDir. Same SQL, same semantics, no separate server needed.
 *
 * Both return { rows, rowCount }. DATE columns are returned as 'YYYY-MM-DD' strings and
 * BIGINT / COUNT(*) as JS numbers on both drivers.
 */

// node-postgres type parsers
types.setTypeParser(1082, (v) => v); // DATE -> string
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10))); // INT8 -> number

let driver = null; // 'pg' | 'pglite'
let pool = null;
let pglite = null;

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function connectPg() {
  pool = new Pool({
    connectionString: config.database.url,
    ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
    max: config.database.maxPool,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  pool.on('error', (err) => console.error('[Database] Idle client error:', err.message));
  const client = await pool.connect();
  client.release();
  driver = 'pg';
}

async function connectPglite() {
  const { PGlite, types: pgliteTypes } = require('@electric-sql/pglite');
  fs.mkdirSync(config.database.localDir, { recursive: true });
  pglite = await PGlite.create(config.database.localDir, {
    parsers: {
      [pgliteTypes.DATE]: (v) => v,
      [pgliteTypes.INT8]: (v) => (v === null ? null : parseInt(v, 10)),
    },
  });
  driver = 'pglite';
}

// Low-level executor used by both query() and transactions.
async function exec(executor, text, params = []) {
  if (driver === 'pglite') {
    const res = await executor.query(text, params);
    return { rows: res.rows || [], rowCount: res.affectedRows ?? (res.rows ? res.rows.length : 0) };
  }
  const res = await executor.query(text, params);
  return { rows: res.rows || [], rowCount: res.rowCount };
}

async function runMigrations() {
  await query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`);
  const applied = new Set((await query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf-8');
    await transaction(async (tx) => {
      if (driver === 'pglite') {
        await tx.raw.exec(sql);
      } else {
        await tx.raw.query(sql);
      }
      await tx.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    console.log(`[Database] Applied migration ${file}`);
  }
}

async function initDb() {
  if (config.database.url) {
    try {
      await connectPg();
      console.log('[Database] Connected to PostgreSQL.');
    } catch (err) {
      if (!config.database.allowLocalFallback) {
        throw new Error(`Cannot connect to DATABASE_URL (${err.message}). Refusing to fall back to a local store in production.`);
      }
      console.warn(`[Database] PostgreSQL unavailable (${err.message}); using embedded PGlite at ${config.database.localDir}.`);
      await connectPglite();
    }
  } else {
    if (config.isProduction && !config.database.allowLocalFallback) {
      throw new Error('DATABASE_URL is required in production (set ALLOW_LOCAL_DB=true to use the embedded store on a persistent disk).');
    }
    await connectPglite();
    console.log(`[Database] Using embedded PostgreSQL (PGlite) at ${config.database.localDir}.`);
  }
  await runMigrations();
  return driver;
}

async function query(text, params = []) {
  if (!driver) throw new Error('Database not initialised');
  try {
    return await exec(driver === 'pglite' ? pglite : pool, text, params);
  } catch (err) {
    console.error('[Database] Query error:', err.message);
    throw err;
  }
}

/**
 * Runs fn inside a transaction. fn receives { query(text, params), raw }.
 */
async function transaction(fn) {
  if (driver === 'pglite') {
    return pglite.transaction(async (tx) => fn({ query: (t, p) => exec(tx, t, p), raw: tx }));
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn({ query: (t, p) => exec(client, t, p), raw: client });
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function close() {
  if (pool) await pool.end().catch(() => {});
  if (pglite) await pglite.close().catch(() => {});
  driver = null;
}

module.exports = {
  initDb,
  query,
  transaction,
  close,
  getDriver: () => driver,
  isPgConnected: () => driver === 'pg',
};
