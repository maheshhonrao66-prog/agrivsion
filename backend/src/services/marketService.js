const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const config = require('../config');
const ml = require('./mlClient');

const API_BASE = 'https://api.data.gov.in/resource';
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

/** data.gov.in returns dd/mm/yyyy. */
function toIsoDate(value) {
  if (!value) return null;
  const s = String(value).trim();
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

class MarketService {
  constructor() {
    this.timer = null;
    this.lastRefresh = null;
    this.lastRefreshError = null;
  }

  get isConfigured() {
    return Boolean(config.market.dataGovApiKey);
  }

  /**
   * Pulls the Agmarknet daily price dataset (optionally filtered) and upserts it.
   * Returns the number of records stored.
   */
  async refreshFromAgmarknet({ commodity, state } = {}) {
    if (!this.isConfigured) return 0;
    let stored = 0;
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = {
        'api-key': config.market.dataGovApiKey,
        format: 'json',
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      };
      if (commodity) params['filters[commodity]'] = commodity;
      if (state) params['filters[state]'] = state;
      const res = await axios.get(`${API_BASE}/${config.market.resourceId}`, { params, timeout: 20000 });
      const records = res.data?.records || [];
      for (const r of records) {
        const date = toIsoDate(r.arrival_date || r.Arrival_Date);
        const modal = Number(r.modal_price ?? r.Modal_Price);
        if (!date || !(modal > 0)) continue;
        await db.query(
          `INSERT INTO market_observations (id, commodity, market_mandi, state, district, arrival_date, min_price, max_price,
             modal_price, variety, grade, source)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Agmarknet (data.gov.in)')
           ON CONFLICT (commodity, market_mandi, district, state, arrival_date, variety, grade)
           DO UPDATE SET min_price = EXCLUDED.min_price, max_price = EXCLUDED.max_price, modal_price = EXCLUDED.modal_price`,
          [`mkt-${uuidv4()}`, (r.commodity || r.Commodity || '').trim(), (r.market || r.Market || '').trim(),
            (r.state || r.State || '').trim(), (r.district || r.District || '').trim(), date,
            Number(r.min_price ?? r.Min_Price) || modal, Number(r.max_price ?? r.Max_Price) || modal, modal,
            (r.variety || r.Variety || '').trim(), (r.grade || r.Grade || '').trim()]
        );
        stored++;
      }
      const total = Number(res.data?.total ?? 0);
      // data.gov.in's public sample key returns at most 10 records per call.
      if (page === 0 && records.length < PAGE_SIZE && total > records.length) {
        this.keyLimited = true;
        console.warn(`[MarketService] The data.gov.in key returned ${records.length} of ${total} records: it is a limited/sample key. `
          + 'Register at data.gov.in and use your own key in DATA_GOV_IN_API_KEY for all-India prices.');
        break;
      }
      this.keyLimited = false;
      if (records.length < PAGE_SIZE || (total && (page + 1) * PAGE_SIZE >= total)) break;
    }
    this.lastRefresh = new Date().toISOString();
    this.lastRefreshError = null;
    return stored;
  }

  startBackgroundRefresh() {
    if (!this.isConfigured || this.timer) {
      if (!this.isConfigured) console.log('[MarketService] DATA_GOV_IN_API_KEY not set; live mandi prices disabled.');
      return;
    }
    const run = () => this.refreshFromAgmarknet()
      .then((n) => console.log(`[MarketService] Stored ${n} Agmarknet price records.`))
      .catch((err) => {
        this.lastRefreshError = err.message;
        console.warn('[MarketService] Agmarknet refresh failed:', err.message);
      });
    setTimeout(run, 5000).unref();
    this.timer = setInterval(run, config.market.refreshMinutes * 60 * 1000);
    this.timer.unref();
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

  status() {
    return {
      source: 'Agmarknet via data.gov.in',
      configured: this.isConfigured,
      keyLimited: Boolean(this.keyLimited),
      lastRefresh: this.lastRefresh,
      lastRefreshError: this.lastRefreshError,
    };
  }

  async getCommodityForecast(commodity, state = null) {
    if (!commodity || !commodity.trim()) {
      return { status: 'UNSUPPORTED_INPUT', available: false, error: 'Commodity name is required.' };
    }
    const name = commodity.trim();
    const load = () => this.getMarketObservations(name, state, 500);

    let observations = await load();
    const distinctDates = () => new Set(observations.map((o) => o.arrival_date)).size;
    if (distinctDates() < 8 && this.isConfigured) {
      try {
        await this.refreshFromAgmarknet({ commodity: name, state });
        observations = await load();
      } catch (err) {
        console.warn('[MarketService] On-demand Agmarknet fetch failed:', err.message);
      }
    }

    if (!observations.length) {
      return {
        status: 'DATA_UNAVAILABLE',
        available: false,
        commodity: name,
        market: this.status(),
        error: this.isConfigured
          ? `No Agmarknet price records found for '${name}'${state ? ` in ${state}` : ''}. Check the commodity spelling (e.g. Tomato, Onion, Wheat).`
          : 'Live mandi prices are not configured on this server (DATA_GOV_IN_API_KEY is not set).',
      };
    }

    const history = observations.map((o) => ({ date: o.arrival_date, price: Number(o.modal_price), mandi: o.market_mandi, state: o.state }));
    const latest = observations[0];
    const base = {
      commodity: name,
      unit: 'INR/quintal',
      market: this.status(),
      latest_observation: { date: latest.arrival_date, modal_price: Number(latest.modal_price), mandi: latest.market_mandi, state: latest.state },
      observed_history: history,
      observation_count: observations.length,
      distinct_days: distinctDates(),
    };

    const mlResult = await ml.postJson('/api/v1/market/forecast', {
      commodity: name,
      observations: history.map(({ date, price }) => ({ date, price })),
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
    return { ...base, ...mlResult, available: true };
  }
}

module.exports = new MarketService();
