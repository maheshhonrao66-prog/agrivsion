/**
 * Finds coordinates for an Indian village / district / state using the free Open-Meteo
 * geocoding API (GeoNames data; no API key). Used when a farm has no GPS coordinates so
 * weather and other location-based advice still work anywhere in India.
 *
 * Never guesses across states: a candidate must be in the farm's state, and a village must
 * also be in the farm's district when GeoNames records one. Returns null when unsure.
 */
const axios = require('axios');
const db = require('../db');
const cacheService = require('./cacheService');

const GEOCODE_URL = process.env.GEOCODING_API_URL || 'https://geocoding-api.open-meteo.com/v1/search';
const CACHE_TTL = 30 * 24 * 3600;

// Older or alternative spellings that farmers (and GeoNames) use for the same state.
const STATE_ALIASES = {
  odisha: ['orissa'],
  uttarakhand: ['uttaranchal'],
  puducherry: ['pondicherry'],
  'jammu and kashmir': ['jammu kashmir', 'j&k', 'jammu & kashmir'],
  'andaman and nicobar islands': ['andaman and nicobar', 'andaman & nicobar islands'],
  'dadra and nagar haveli and daman and diu': ['dadra and nagar haveli', 'daman and diu'],
  delhi: ['nct of delhi', 'new delhi', 'national capital territory of delhi'],
  telangana: ['telengana'],
  chhattisgarh: ['chattisgarh', 'chhatisgarh'],
};

/** Lower-case, strip diacritics, punctuation and words like "district". */
function norm(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(district|dist|division|tehsil|taluka|taluk|mandal|block)\b\.?/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalState(value) {
  const s = norm(value);
  if (!s) return '';
  for (const [canon, aliases] of Object.entries(STATE_ALIASES)) {
    if (s === canon || aliases.map(norm).includes(s)) return canon;
  }
  return s;
}

/** True when two place names match, allowing a trailing word ("Kallakurichi" vs "Kallakurichi Taluk"). */
function sameName(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}

async function search(name) {
  const q = norm(name);
  if (q.length < 2) return [];
  const key = `geo:v1:${q}`;
  const cached = await cacheService.get(key);
  if (cached) return cached;
  const res = await axios.get(GEOCODE_URL, {
    params: { name: q, count: 30, countryCode: 'IN', language: 'en', format: 'json' },
    timeout: 8000,
  });
  const results = (res.data?.results || []).filter((r) => r.country_code === 'IN');
  await cacheService.set(key, results, CACHE_TTL);
  return results;
}

const FEATURE_RANK = { PPLC: 5, PPLA: 4, PPLA2: 4, ADM2: 4, PPLA3: 3, PPLA4: 2, PPL: 1 };

class GeocodingService {
  /**
   * Resolves { village, district, state } to { latitude, longitude, label, precision } or null.
   * precision is 'village' or 'district'.
   */
  async locate({ village, district, state } = {}) {
    const wantState = canonicalState(state);
    const inState = (r) => !wantState || canonicalState(r.admin1) === wantState;

    // 1) Village: must be in the state, and in the district when GeoNames knows it.
    if (village && norm(village).length >= 2) {
      try {
        const hits = (await search(village)).filter((r) => sameName(r.name, village) && inState(r));
        const inDistrict = district ? hits.filter((r) => r.admin2 && sameName(r.admin2, district)) : hits;
        const pick = inDistrict.length ? inDistrict[0]
          : (!district || (hits.length === 1 && !hits[0].admin2) ? hits[0] : null);
        if (pick) return this.toResult(pick, 'village');
      } catch (err) {
        console.warn('[Geocoding] village lookup failed:', err.message);
      }
    }

    // 2) District: the district's headquarters town or the district itself.
    if (district && norm(district).length >= 2) {
      try {
        const hits = (await search(district)).filter(inState);
        const scored = hits
          .map((r) => {
            let score = 0;
            if (sameName(r.name, district)) score += 10;
            if (r.admin2 && sameName(r.admin2, district)) score += 6;
            score += FEATURE_RANK[r.feature_code] || 0;
            score += Math.min(3, Math.log10((r.population || 0) + 1) / 2);
            return { r, score };
          })
          .filter((x) => x.score >= 6) // the name or the district must match, not just the state
          .sort((a, b) => b.score - a.score);
        if (scored.length) return this.toResult(scored[0].r, 'district');
      } catch (err) {
        console.warn('[Geocoding] district lookup failed:', err.message);
      }
    }
    return null;
  }

  toResult(r, precision) {
    return {
      latitude: Math.round(r.latitude * 1e5) / 1e5,
      longitude: Math.round(r.longitude * 1e5) / 1e5,
      label: [r.name, r.admin2, r.admin1].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', '),
      precision,
    };
  }

  /** Place search for the weather page: Indian places matching free text, best first. */
  async searchPlaces(query, limit = 8) {
    const results = await search(query);
    return results
      .slice()
      .sort((a, b) => (FEATURE_RANK[b.feature_code] || 0) - (FEATURE_RANK[a.feature_code] || 0)
        || (b.population || 0) - (a.population || 0))
      .slice(0, limit)
      .map((r) => ({
        name: r.name,
        district: r.admin2 || null,
        state: r.admin1 || null,
        latitude: r.latitude,
        longitude: r.longitude,
        label: [r.name, r.admin2, r.admin1].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', '),
      }));
  }

  /**
   * Fills a farm's missing coordinates from its saved village/district/state and stores them,
   * so every location-based feature works. Returns { latitude, longitude, precision } or null.
   */
  async ensureFarmCoordinates(farm, location) {
    if (!farm) return null;
    if (farm.latitude != null && farm.longitude != null) {
      return { latitude: Number(farm.latitude), longitude: Number(farm.longitude), precision: 'saved' };
    }
    let loc = location;
    if (!loc) {
      loc = (await db.query('SELECT state, district, village FROM farm_locations WHERE farm_id = $1', [farm.id])).rows[0];
    }
    if (!loc) return null;
    // The farm form's "Village / Location name" is stored as farms.location_name.
    const found = await this.locate({ village: loc.village || farm.location_name, district: loc.district, state: loc.state });
    if (!found) return null;
    await db.query(
      'UPDATE farms SET latitude = $1, longitude = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 AND latitude IS NULL',
      [found.latitude, found.longitude, farm.id]
    );
    farm.latitude = found.latitude;
    farm.longitude = found.longitude;
    console.log(`[Geocoding] Farm ${farm.id}: coordinates set from ${found.precision} (${found.label}).`);
    return found;
  }

  /** Locates every farm saved without coordinates (run once at startup, in the background). */
  async backfillMissingFarms() {
    const rows = (await db.query(
      `SELECT f.id, f.location_name, f.latitude, f.longitude, l.state, l.district, l.village
         FROM farms f JOIN farm_locations l ON l.farm_id = f.id
        WHERE f.latitude IS NULL OR f.longitude IS NULL`
    )).rows;
    let located = 0;
    for (const farm of rows) {
      try {
        if (await this.ensureFarmCoordinates(farm, { state: farm.state, district: farm.district, village: farm.village })) located++;
      } catch (err) {
        console.warn(`[Geocoding] Farm ${farm.id}: ${err.message}`);
      }
    }
    if (rows.length) console.log(`[Geocoding] Located ${located} of ${rows.length} farms that had no coordinates.`);
    return { missing: rows.length, located };
  }
}

module.exports = new GeocodingService();
module.exports.norm = norm;
