const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const config = require('../config');
const ml = require('./mlClient');

// DATA_GOV_IN_BASE_URL lets the cloud backend reach data.gov.in through the Mumbai relay (it refuses non-Indian servers).
const API_BASE = (process.env.DATA_GOV_IN_BASE_URL || 'https://api.data.gov.in/resource').replace(/\/+$/, '');
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
// Days of history fetched for a commodity whose trend is requested.
const HISTORY_DAYS = 30;
const HISTORY_CONCURRENCY = 6;
const MIN_FORECAST_DAYS = 8;
const INSERT_BATCH = 250;
const BACKFILL_WAIT_MS = 20000; // the browser gives up at 30 s
const PRELOAD_COMMODITIES = 20;

/** data.gov.in returns dd/mm/yyyy. */
function toIsoDate(value) {
  if (!value) return null;
  const s = String(value).trim();
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const toDmy = (d) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
const pick = (r, a, b) => r[a] ?? r[b];
const isoDay = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const str = (v) => String(v ?? '').trim();

/** Maps a data.gov.in record (either dataset's field casing) to a row, or null if unusable. */
function toRow(r) {
  const date = toIsoDate(pick(r, 'arrival_date', 'Arrival_Date'));
  const modal = Number(pick(r, 'modal_price', 'Modal_Price'));
  if (!date || !(modal > 0)) return null;
  return {
    commodity: str(pick(r, 'commodity', 'Commodity')),
    market: str(pick(r, 'market', 'Market')),
    state: str(pick(r, 'state', 'State')),
    district: str(pick(r, 'district', 'District')),
    date,
    min: Number(pick(r, 'min_price', 'Min_Price')) || modal,
    max: Number(pick(r, 'max_price', 'Max_Price')) || modal,
    modal,
    variety: str(pick(r, 'variety', 'Variety')),
    grade: str(pick(r, 'grade', 'Grade')),
  };
}

// Everyday crop names -> Agmarknet's commodity names.
const COMMODITY_ALIASES = {
  soybean: 'Soyabean', soya: 'Soyabean', soyabean: 'Soyabean',
  // Farmers sell paddy, not milled rice: "rice price" means the paddy rate.
  paddy: 'Paddy(Common)', dhan: 'Paddy(Common)', rice: 'Paddy(Common)',
  'gram / chickpea': 'Bengal Gram(Gram)(Whole)', 'tur (pigeon pea)': 'Red gram/Arhar/Tur(whole)',
  gram: 'Bengal Gram(Gram)(Whole)', chana: 'Bengal Gram(Gram)(Whole)', chickpea: 'Bengal Gram(Gram)(Whole)', 'bengal gram': 'Bengal Gram(Gram)(Whole)',
  tur: 'Red gram/Arhar/Tur(whole)', arhar: 'Red gram/Arhar/Tur(whole)', 'pigeon pea': 'Red gram/Arhar/Tur(whole)', 'red gram': 'Red gram/Arhar/Tur(whole)',
  moong: 'Green Gram(Moong)(Whole)', 'green gram': 'Green Gram(Moong)(Whole)', mung: 'Green Gram(Moong)(Whole)',
  urad: 'Black Gram(Urd Beans)(Whole)', 'black gram': 'Black Gram(Urd Beans)(Whole)',
  bajra: 'Bajra(Pearl Millet/Cumbu)', 'pearl millet': 'Bajra(Pearl Millet/Cumbu)',
  jowar: 'Jowar(Sorghum)', sorghum: 'Jowar(Sorghum)',
  // Most mandis report green chilli (about 17x more reports than dry chillies).
  chilli: 'Green Chilli', chili: 'Green Chilli', 'green chilli': 'Green Chilli',
  'red chilli': 'Dry Chillies', 'dry chilli': 'Dry Chillies',
  okra: 'Bhindi(Ladies Finger)', bhindi: 'Bhindi(Ladies Finger)', 'ladies finger': 'Bhindi(Ladies Finger)',
  brinjal: 'Brinjal', eggplant: 'Brinjal',
};

/** Runs fn over items with at most `limit` in flight. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

class MarketService {
  constructor() {
    this.timer = null;
    this.lastRefresh = null;
    this.lastRefreshError = null;
    this.historyInFlight = new Map(); // commodity|state -> Promise
  }

  get isConfigured() {
    return Boolean(config.market.dataGovApiKey);
  }

  /** Upserts rows in multi-row statements. Returns the number of rows written. */
  async storeRows(rows) {
    // One row per unique key, or ON CONFLICT would touch the same row twice in a statement.
    const unique = new Map();
    for (const r of rows) {
      if (!r || !r.commodity || !r.market || !r.state) continue;
      unique.set([r.commodity, r.market, r.district, r.state, r.date, r.variety, r.grade].join('|'), r);
    }
    const all = [...unique.values()];
    for (let i = 0; i < all.length; i += INSERT_BATCH) {
      const batch = all.slice(i, i + INSERT_BATCH);
      const values = [];
      const params = [];
      batch.forEach((r, j) => {
        const b = j * 11;
        values.push(`($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11},'Agmarknet (data.gov.in)')`);
        params.push(`mkt-${uuidv4()}`, r.commodity, r.market, r.state, r.district, r.date, r.min, r.max, r.modal, r.variety, r.grade);
      });
      await db.query(
        `INSERT INTO market_observations (id, commodity, market_mandi, state, district, arrival_date, min_price, max_price,
           modal_price, variety, grade, source)
         VALUES ${values.join(',')}
         ON CONFLICT (commodity, market_mandi, district, state, arrival_date, variety, grade)
         DO UPDATE SET min_price = EXCLUDED.min_price, max_price = EXCLUDED.max_price, modal_price = EXCLUDED.modal_price`,
        params
      );
    }
    return all.length;
  }

  /** Fetches every page of one data.gov.in query. */
  async fetchAll(resourceId, filters, { detectLimitedKey = false, timeout = 25000 } = {}) {
    const rows = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = { 'api-key': config.market.dataGovApiKey, format: 'json', limit: PAGE_SIZE, offset: page * PAGE_SIZE };
      for (const [k, v] of Object.entries(filters)) if (v) params[`filters[${k}]`] = v;
      let res;
      try {
        res = await axios.get(`${API_BASE}/${resourceId}`, { params, timeout });
      } catch (err) {
        if (err.response && err.response.status < 500) throw err;
        // data.gov.in is sometimes slow: one more, more patient, try for this page.
        res = await axios.get(`${API_BASE}/${resourceId}`, { params, timeout: Math.max(timeout, 60000) });
      }
      const records = res.data?.records || [];
      for (const r of records) rows.push(toRow(r));
      const total = Number(res.data?.total ?? 0);
      // data.gov.in's public sample key returns at most 10 records per call.
      if (detectLimitedKey && page === 0) {
        this.keyLimited = records.length < PAGE_SIZE && total > records.length;
        if (this.keyLimited) {
          console.warn(`[MarketService] The data.gov.in key returned ${records.length} of ${total} records: it is a limited/sample key. `
            + 'Register at data.gov.in and use your own key in DATA_GOV_IN_API_KEY for all-India prices.');
          break;
        }
      }
      if (records.length < PAGE_SIZE || (total && (page + 1) * PAGE_SIZE >= total)) break;
    }
    return rows;
  }

  /**
   * Pulls the Agmarknet current-day price dataset (optionally filtered) and upserts it.
   * Returns the number of records stored.
   */
  async refreshFromAgmarknet({ commodity, state } = {}) {
    if (!this.isConfigured) return 0;
    const rows = await this.fetchAll(config.market.resourceId, { commodity, state }, { detectLimitedKey: true });
    const stored = await this.storeRows(rows);
    this.lastRefresh = new Date().toISOString();
    this.lastRefreshError = null;
    return stored;
  }

  /**
   * Fills the last HISTORY_DAYS days of prices for one commodity from the historical
   * Agmarknet dataset, skipping days already stored. Returns the number of rows stored.
   */
  async backfillHistory(commodity, state = null) {
    if (!this.isConfigured || !commodity) return 0;
    const key = `${commodity.toLowerCase()}|${(state || '').toLowerCase()}`;
    if (this.historyInFlight.has(key)) return this.historyInFlight.get(key);
    const run = (async () => {
      const have = new Set((await db.query(
        `SELECT DISTINCT arrival_date::text AS d FROM market_observations
          WHERE LOWER(commodity) = LOWER($1) AND arrival_date >= CURRENT_DATE - $2::int
            ${state ? 'AND LOWER(state) = LOWER($3)' : ''}`,
        state ? [commodity, HISTORY_DAYS, state] : [commodity, HISTORY_DAYS]
      )).rows.map((r) => String(r.d).slice(0, 10)));
      const days = [];
      for (let i = 1; i <= HISTORY_DAYS; i++) {
        const d = new Date(Date.now() - i * 86400000);
        const iso = d.toISOString().slice(0, 10);
        if (!have.has(iso)) days.push(d);
      }
      let stored = 0;
      const fetchDay = async (d, timeout) => {
        const rows = await this.fetchAll(config.market.historyResourceId,
          { Commodity: commodity, State: state, Arrival_Date: toDmy(d) }, { timeout });
        stored += await this.storeRows(rows);
      };
      // data.gov.in is sometimes slow: failed days get one more, more patient, try.
      let failed = [];
      await mapLimit(days, HISTORY_CONCURRENCY, async (d) => {
        try { await fetchDay(d, 25000); } catch { failed.push(d); }
      });
      if (failed.length) {
        const retry = failed;
        failed = [];
        await mapLimit(retry, 3, async (d) => {
          try { await fetchDay(d, 60000); } catch (err) { failed.push(d); if (failed.length === 1) console.warn(`[MarketService] History for ${commodity} ${toDmy(d)}: ${err.message}`); }
        });
      }
      console.log(`[MarketService] ${commodity}${state ? ` (${state})` : ''}: stored ${stored} historical price records for ${days.length} days`
        + (failed.length ? ` (${failed.length} days unavailable)` : '') + '.');
      return stored;
    })();
    this.historyInFlight.set(key, run);
    try {
      return await run;
    } finally {
      this.historyInFlight.delete(key);
    }
  }

  /**
   * Live tracking: asks data.gov.in (1 record) when the current-day dataset was last
   * published, and downloads it again only when that changed (or `force`).
   * Concurrent callers share one check.
   */
  async checkForUpdates({ force = false } = {}) {
    if (!this.isConfigured) return this.status();
    if (this.checkInFlight) return this.checkInFlight;
    this.checkInFlight = (async () => {
      try {
        const res = await axios.get(`${API_BASE}/${config.market.resourceId}`, {
          params: { 'api-key': config.market.dataGovApiKey, format: 'json', limit: 1 },
          timeout: 20000,
        });
        this.lastCheck = new Date().toISOString();
        const published = res.data?.updated_date || null;
        if (force || !this.datasetUpdatedAt || published !== this.datasetUpdatedAt) {
          const n = await this.refreshFromAgmarknet();
          this.datasetUpdatedAt = published;
          this.datasetTotal = Number(res.data?.total) || null;
          console.log(`[MarketService] Agmarknet published ${published}; stored ${n} price records.`);
          if (!this.preloaded && !this.keyLimited) {
            this.preloaded = true;
            this.preloadHistory().catch((err) => console.warn('[MarketService] History preload stopped:', err.message));
          }
        }
        this.lastRefreshError = null;
      } catch (err) {
        this.lastRefreshError = err.message;
        console.warn('[MarketService] Agmarknet check failed:', err.message, '- retrying in 2 minutes.');
        if (this.timer && !this.retryTimer) {
          this.retryTimer = setTimeout(() => { this.retryTimer = null; this.checkForUpdates(); }, 2 * 60 * 1000);
          this.retryTimer.unref();
        }
      } finally {
        this.checkInFlight = null;
      }
      return this.status();
    })();
    return this.checkInFlight;
  }

  startBackgroundRefresh() {
    if (!this.isConfigured || this.timer) {
      if (!this.isConfigured) console.log('[MarketService] DATA_GOV_IN_API_KEY not set; live mandi prices disabled.');
      return;
    }
    const everyMs = config.market.checkMinutes * 60 * 1000;
    this.checkEveryMs = everyMs;
    setTimeout(() => this.checkForUpdates({ force: true }), 5000).unref();
    this.timer = setInterval(() => this.checkForUpdates(), everyMs);
    this.timer.unref();
  }

  /**
   * Fills price history for the most-reported commodities (by today's mandi reports), one
   * commodity at a time, so their 14-day outlook is ready without a wait.
   */
  async preloadHistory(count = PRELOAD_COMMODITIES) {
    const top = (await db.query(
      `SELECT commodity FROM market_observations
        WHERE arrival_date >= CURRENT_DATE - 3
        GROUP BY commodity ORDER BY COUNT(*) DESC LIMIT $1`,
      [count]
    )).rows.map((r) => r.commodity);
    for (const commodity of top) {
      const days = (await this.dailySeries(commodity)).length;
      if (days >= HISTORY_DAYS - 5) continue;
      await this.backfillHistory(commodity);
    }
    console.log(`[MarketService] Price history ready for the top ${top.length} commodities.`);
  }

  stopBackgroundRefresh() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async getMarketObservations(commodity = null, state = null, limit = 50) {
    const where = [];
    const params = [];
    if (commodity) { params.push(`%${commodity.trim()}%`); where.push(`commodity ILIKE $${params.length}`); }
    if (state) { params.push(state.trim()); where.push(`LOWER(state) = LOWER($${params.length})`); }
    params.push(Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500));
    const sql = `SELECT * FROM market_observations ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                 ORDER BY arrival_date DESC, modal_price DESC LIMIT $${params.length}`;
    const result = await db.query(sql, params);
    return result.rows;
  }

  /**
   * Price summary for a chat answer: the day's median across all reporting mandis (with the
   * spread), and the latest reports from the farmer's state. Exact commodity name only, so
   * "Onion" never picks up "Onion Green". Returns null when nothing is stored.
   */
  async priceSummary(commodity, state = null, limit = 5) {
    const name = await this.resolveCommodity(commodity);
    const day = (await db.query(
      `SELECT arrival_date::text AS date, COUNT(*)::int AS mandis,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY modal_price) AS median,
              percentile_cont(0.1) WITHIN GROUP (ORDER BY modal_price) AS p10,
              percentile_cont(0.9) WITHIN GROUP (ORDER BY modal_price) AS p90
         FROM market_observations
        WHERE LOWER(commodity) = LOWER($1)
          AND arrival_date = (SELECT MAX(arrival_date) FROM market_observations WHERE LOWER(commodity) = LOWER($1))
        GROUP BY arrival_date`,
      [name]
    )).rows[0];
    if (!day) return null;
    const local = state ? (await db.query(
      `SELECT market_mandi, district, modal_price, min_price, max_price, arrival_date::text AS day FROM market_observations
        WHERE LOWER(commodity) = LOWER($1) AND LOWER(state) = LOWER($2)
          AND arrival_date >= (SELECT MAX(arrival_date) FROM market_observations WHERE LOWER(commodity) = LOWER($1)) - 7
        ORDER BY arrival_date DESC, market_mandi LIMIT $3`,
      [name, state, limit]
    )).rows : [];
    return {
      commodity: name,
      date: String(day.date).slice(0, 10),
      mandis: day.mandis,
      median: Math.round(Number(day.median)),
      p10: Math.round(Number(day.p10)),
      p90: Math.round(Number(day.p90)),
      local,
    };
  }

  /**
   * Agmarknet's exact commodity name for what the farmer typed ("onion" -> "Onion",
   * "bhindi" -> "Bhindi(Ladies Finger)"). Exact matches win over partial ones.
   */
  async resolveCommodity(input) {
    const name = COMMODITY_ALIASES[input.toLowerCase().trim()] || input;
    const rows = (await db.query(
      `SELECT commodity, COUNT(*)::int AS n FROM market_observations
        WHERE commodity ILIKE $1 GROUP BY commodity ORDER BY (LOWER(commodity) = LOWER($2)) DESC, n DESC LIMIT 1`,
      [`%${name}%`, name]
    )).rows;
    if (rows.length) return rows[0].commodity;
    return name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }

  /** One point per day: the median modal price across reporting mandis, last 60 days. */
  async dailySeries(commodity, state = null) {
    const params = [commodity];
    let stateSql = '';
    if (state) { params.push(state); stateSql = `AND LOWER(state) = LOWER($${params.length})`; }
    const rows = (await db.query(
      `SELECT arrival_date::text AS date,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY modal_price) AS price,
              COUNT(*)::int AS mandis
         FROM market_observations
        WHERE LOWER(commodity) = LOWER($1) ${stateSql}
          AND arrival_date >= CURRENT_DATE - 60
        GROUP BY arrival_date
        ORDER BY arrival_date`,
      params
    )).rows;
    return rows.map((r) => ({ date: String(r.date).slice(0, 10), price: Math.round(Number(r.price)), mandis: r.mandis }));
  }

  status() {
    return {
      source: 'Agmarknet via data.gov.in',
      configured: this.isConfigured,
      keyLimited: Boolean(this.keyLimited),
      live: this.isConfigured && Boolean(this.timer),
      datasetUpdatedAt: this.datasetUpdatedAt || null, // when Agmarknet last published
      datasetReports: this.datasetTotal || null, // mandi reports in that publication
      lastCheck: this.lastCheck || null, // when this server last asked
      nextCheck: this.lastCheck && this.checkEveryMs
        ? new Date(new Date(this.lastCheck).getTime() + this.checkEveryMs).toISOString() : null,
      lastRefresh: this.lastRefresh,
      lastRefreshError: this.lastRefreshError,
    };
  }

  async getCommodityForecast(commodity, state = null) {
    if (!commodity || !commodity.trim()) {
      return { status: 'UNSUPPORTED_INPUT', available: false, error: 'Commodity name is required.' };
    }
    const name = await this.resolveCommodity(commodity.trim());

    let series = await this.dailySeries(name, state);
    // Only download history for a commodity some mandi has reported: an unknown or misspelled
    // name would otherwise cost HISTORY_DAYS data.gov.in calls on every request.
    const known = series.length > 0 || (await db.query(
      'SELECT 1 FROM market_observations WHERE LOWER(commodity) = LOWER($1) LIMIT 1', [name]
    )).rows.length > 0;
    if (known && series.length < MIN_FORECAST_DAYS && this.isConfigured) {
      // Wait a limited time so the browser does not time out; the download continues
      // in the background and the next request finds the history stored.
      const backfill = this.backfillHistory(name, state).then(() => 'done', (err) => {
        console.warn('[MarketService] History backfill failed:', err.message);
        return 'failed';
      });
      const outcome = await Promise.race([backfill, new Promise((r) => setTimeout(() => r('pending'), BACKFILL_WAIT_MS))]);
      series = await this.dailySeries(name, state);
      if (outcome === 'pending' && series.length < MIN_FORECAST_DAYS) {
        return {
          status: 'PREPARING',
          available: false,
          preparing: true,
          commodity: name,
          market: this.status(),
          distinct_days: series.length,
          error: `Collecting the last ${HISTORY_DAYS} days of ${name} prices from Agmarknet. The first time takes about a minute; this page updates by itself.`,
        };
      }
    }

    if (!series.length) {
      return {
        status: 'DATA_UNAVAILABLE',
        available: false,
        commodity: name,
        market: this.status(),
        error: this.isConfigured
          ? `No Agmarknet price records found for '${commodity.trim()}'${state ? ` in ${state}` : ''}. Check the commodity spelling (e.g. Tomato, Onion, Wheat).`
          : 'Live mandi prices are not configured on this server (DATA_GOV_IN_API_KEY is not set).',
      };
    }

    // The newest individual mandi report, for "latest price" displays.
    const latest = (await db.query(
      `SELECT * FROM market_observations WHERE LOWER(commodity) = LOWER($1) ${state ? 'AND LOWER(state) = LOWER($2)' : ''}
        ORDER BY arrival_date DESC, modal_price DESC LIMIT 1`,
      state ? [name, state] : [name]
    )).rows[0];

    const base = {
      commodity: name,
      unit: 'INR/quintal',
      scope: state || 'All India',
      series_basis: 'Daily median modal price across reporting mandis',
      market: this.status(),
      latest_observation: latest
        ? { date: isoDay(latest.arrival_date), modal_price: Number(latest.modal_price), mandi: latest.market_mandi, state: latest.state }
        : null,
      observed_history: series,
      observation_count: series.reduce((s, p) => s + p.mandis, 0),
      distinct_days: series.length,
    };

    const mlResult = await ml.postJson('/api/v1/market/forecast', {
      commodity: name,
      observations: series.map(({ date, price }) => ({ date, price })),
      forecast_days: 14,
    });
    if (mlResult.status !== 'ANALYSIS_COMPLETE') {
      return {
        ...base,
        status: mlResult.status || 'MODEL_UNAVAILABLE',
        available: false,
        error: mlResult.error || 'A forecast could not be produced.',
      };
    }
    // Keep the backend's history: it also carries how many mandis each day's median covers.
    return { ...base, ...mlResult, observed_history: base.observed_history, available: true };
  }
}

module.exports = new MarketService();
