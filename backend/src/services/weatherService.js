const axios = require('axios');
const db = require('../db');
const config = require('../config');
const cacheService = require('./cacheService');
const geocodingService = require('./geocodingService');

const DAY_MS = 86400000;
const isoDate = (d) => new Date(d).toISOString().slice(0, 10);
const round1 = (v) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10) / 10);
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

class WeatherService {
  /**
   * Resolves farm coordinates/name. Returns null when the farm does not exist.
   */
  async resolveFarm(farmId) {
    const res = await db.query(
      `SELECT f.id, f.name, f.location_name, f.latitude, f.longitude, l.district, l.state, l.village
         FROM farms f LEFT JOIN farm_locations l ON l.farm_id = f.id
        WHERE f.id = $1`,
      [farmId]
    );
    const farm = res.rows[0] || null;
    // Farms saved without GPS get coordinates from their village/district/state.
    if (farm && (farm.latitude == null || farm.longitude == null)) {
      try {
        await geocodingService.ensureFarmCoordinates(farm, { village: farm.village, district: farm.district, state: farm.state });
      } catch (err) {
        console.warn('[WeatherService] Could not locate farm:', err.message);
      }
    }
    return farm;
  }

  /**
   * Live forecast for a farm or explicit coordinates. Never invents a location:
   * without coordinates it returns DATA_UNAVAILABLE.
   */
  async getWeather({ farmId, latitude, longitude, locationName } = {}) {
    let lat = latitude;
    let lon = longitude;
    let resolvedName = locationName || null;

    if (farmId && (lat == null || lon == null)) {
      const farm = await this.resolveFarm(farmId);
      if (farm) {
        lat = farm.latitude != null ? Number(farm.latitude) : null;
        lon = farm.longitude != null ? Number(farm.longitude) : null;
        const region = [farm.district, farm.state].filter(Boolean).join(', ');
        resolvedName = region ? `${farm.name} (${region})` : farm.name;
      }
    }

    if (lat == null || lon == null || Number.isNaN(lat) || Number.isNaN(lon)
      || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return this.getUnavailableWeather(farmId
        ? 'Could not find this farm on the map from its village/district/state. Edit the farm under My Farms and use the GPS button, or check the district spelling.'
        : 'No location selected. Choose a farm, search a village or district, or use GPS.');
    }
    resolvedName = resolvedName || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

    const cacheKey = `weather:v2:${lat.toFixed(3)}:${lon.toFixed(3)}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) return { ...cached, current: { ...cached.current, locationName: resolvedName, farmName: resolvedName } };

    try {
      // One retry: a slow or dropped connection should not blank the forecast.
      const fetchForecast = (params) => axios.get(`${config.weatherApi.baseUrl}/forecast`, { params, timeout: 12000 });
      const params = {
        latitude: lat,
        longitude: lon,
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,uv_index,surface_pressure',
        hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,et0_fao_evapotranspiration,sunrise,sunset',
        timezone: 'auto',
        forecast_days: 7,
      };
      let response;
      try {
        response = await fetchForecast(params);
      } catch (firstErr) {
        if (firstErr.response && firstErr.response.status < 500) throw firstErr;
        console.warn(`[WeatherService] Open-Meteo attempt failed (${firstErr.message}); retrying once.`);
        response = await fetchForecast(params);
      }
      const data = response.data;
      if (!data.current || data.current.temperature_2m == null) {
        return this.getUnavailableWeather('Weather provider response is missing current conditions.');
      }

      const current = {
        temperatureC: round1(data.current.temperature_2m),
        apparentTempC: round1(data.current.apparent_temperature),
        humidityPct: Math.round(data.current.relative_humidity_2m),
        rainfallMm: round1(data.current.precipitation ?? 0),
        windSpeedKmh: Math.round(data.current.wind_speed_10m),
        windDirectionDeg: data.current.wind_direction_10m ?? null,
        uvIndex: round1(data.current.uv_index),
        surfacePressureHpa: data.current.surface_pressure != null ? Math.round(data.current.surface_pressure) : null,
        condition: this.mapWmoCode(data.current.weather_code),
        weatherCode: data.current.weather_code ?? null,
        observedAtLocal: data.current.time,
        timezone: data.timezone,
        locationName: resolvedName,
        farmName: resolvedName,
        coordinates: { latitude: lat, longitude: lon },
        elevation: data.elevation ?? null,
      };

      // Hourly: times are local to the farm (timezone=auto), so align with current.time, not server UTC.
      const hourly = data.hourly || {};
      const hTimes = hourly.time || [];
      const currentHour = (data.current.time || '').slice(0, 13);
      let startIdx = hTimes.findIndex((t) => t.slice(0, 13) === currentHour);
      if (startIdx === -1) startIdx = 0;
      const hourlyNext24h = [];
      for (let i = startIdx; i < Math.min(startIdx + 24, hTimes.length); i++) {
        const hh = parseInt(hTimes[i].slice(11, 13), 10);
        hourlyNext24h.push({
          time: hTimes[i],
          hourLabel: `${((hh + 11) % 12) + 1} ${hh < 12 ? 'AM' : 'PM'}`,
          tempC: round1(hourly.temperature_2m?.[i]),
          humidityPct: hourly.relative_humidity_2m?.[i] ?? null,
          rainProbPct: hourly.precipitation_probability?.[i] ?? null,
          windSpeedKmh: hourly.wind_speed_10m?.[i] != null ? Math.round(hourly.wind_speed_10m[i]) : null,
          condition: this.mapWmoCode(hourly.weather_code?.[i]),
          weatherCode: hourly.weather_code?.[i] ?? null,
        });
      }

      const daily = data.daily || {};
      const dates = daily.time || [];
      const dailyForecast = [];
      let totalGdd = 0;
      let total7dRain = 0;
      let total7dEt0 = 0;
      for (let i = 0; i < Math.min(dates.length, 7); i++) {
        const maxT = daily.temperature_2m_max?.[i];
        const minT = daily.temperature_2m_min?.[i];
        if (maxT == null || minT == null) continue;
        const gdd = Math.max(0, round1((maxT + minT) / 2 - 10));
        totalGdd += gdd;
        const rainMm = round1(daily.precipitation_sum?.[i] ?? 0);
        total7dRain += rainMm;
        const et0 = round1(daily.et0_fao_evapotranspiration?.[i]);
        if (et0 != null) total7dEt0 += et0;
        const weekday = WEEKDAYS[new Date(`${dates[i]}T00:00:00Z`).getUTCDay()];
        dailyForecast.push({
          date: dates[i],
          dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : weekday,
          tempMaxC: round1(maxT),
          tempMinC: round1(minT),
          rainProbPct: daily.precipitation_probability_max?.[i] ?? null,
          rainfallMm: rainMm,
          windSpeedMaxKmh: daily.wind_speed_10m_max?.[i] != null ? Math.round(daily.wind_speed_10m_max[i]) : null,
          uvIndexMax: round1(daily.uv_index_max?.[i]),
          et0Mm: et0,
          condition: this.mapWmoCode(daily.weather_code?.[i]),
          weatherCode: daily.weather_code?.[i] ?? null,
          sunrise: daily.sunrise?.[i] ? daily.sunrise[i].slice(11, 16) : null,
          sunset: daily.sunset?.[i] ? daily.sunset[i].slice(11, 16) : null,
          gdd,
        });
      }

      const today = dailyForecast[0] || {};
      const windNow = current.windSpeedKmh;
      const rainRiskToday = today.rainProbPct ?? 0;
      let sprayingScore = 'Optimal';
      let sprayingAdvice = `Wind ${windNow} km/h and ${rainRiskToday}% rain chance today: suitable for spraying.`;
      // Same limits as the farm copilot (decisionEngine): wind > 15 km/h or rain chance >= 40%.
      if (windNow > 15 || rainRiskToday >= 40) {
        sprayingScore = 'Unfavorable';
        sprayingAdvice = `Drift risk (wind ${windNow} km/h) or wash-off risk (${rainRiskToday}% rain chance). Delay sprays.`;
      } else if (windNow > 10 || rainRiskToday > 25) {
        sprayingScore = 'Moderate';
        sprayingAdvice = 'Spray early in the morning, before winds pick up.';
      }

      let irrigationStatus = 'Irrigate as Planned';
      let irrigationAdvice = `Forecast 7-day rain ${round1(total7dRain)} mm vs reference evapotranspiration ${round1(total7dEt0)} mm.`;
      if (total7dRain > 25) {
        irrigationStatus = 'Hold Irrigation';
        irrigationAdvice = `${round1(total7dRain)} mm of rain forecast over 7 days. Pause irrigation to avoid waterlogging.`;
      } else if (total7dEt0 > 30 && total7dRain < 5) {
        irrigationStatus = 'Increase Irrigation';
        irrigationAdvice = `High evaporative demand (${round1(total7dEt0)} mm ET0) with little rain forecast. Increase irrigation.`;
      }

      const peakTemp = dailyForecast.length ? Math.max(...dailyForecast.map((d) => d.tempMaxC)) : null;
      const lowestTemp = dailyForecast.length ? Math.min(...dailyForecast.map((d) => d.tempMinC)) : null;
      let thermalAlert = 'Temperatures within normal range for most crops.';
      if (peakTemp != null && peakTemp >= 38) {
        thermalAlert = `Heat stress risk: ${peakTemp}°C peak expected. Irrigate in the evening and avoid midday field operations.`;
      } else if (lowestTemp != null && lowestTemp <= 8) {
        thermalAlert = `Chilling risk: ${lowestTemp}°C minimum expected. Protect seedlings and nurseries.`;
      }

      const weatherResult = {
        status: 'ANALYSIS_COMPLETE',
        current,
        hourlyNext24h,
        dailyForecast,
        agronomicAdvisory: {
          sprayingWindow: { score: sprayingScore, suitable: sprayingScore !== 'Unfavorable', advice: sprayingAdvice },
          irrigationPlan: {
            status: irrigationStatus,
            advice: irrigationAdvice,
            totalRain7dMm: round1(total7dRain),
            totalEt07dMm: round1(total7dEt0),
          },
          thermalAlerts: { peakTempC: peakTemp, lowestTempC: lowestTemp, advice: thermalAlert },
        },
        gddSummary: dailyForecast.length ? {
          sevenDayAccumulation: round1(totalGdd),
          dailyRate: round1(totalGdd / dailyForecast.length),
          baseTempC: 10.0,
        } : null,
        source: 'Open-Meteo forecast API',
        timestamp: new Date().toISOString(),
      };

      await cacheService.set(cacheKey, weatherResult, 600);
      return weatherResult;
    } catch (apiErr) {
      console.warn('[WeatherService] Forecast request failed:', apiErr.message);
      return this.getUnavailableWeather(`Live weather provider unavailable: ${apiErr.message}`);
    }
  }

  async getWeatherForFarm(farmId) {
    return this.getWeather({ farmId });
  }

  /**
   * Observed daily weather between startDate and yesterday (local), from the Open-Meteo
   * historical archive (ERA5, ~5 day lag) topped up with the forecast API's recent past days.
   * Returns { days: [{date, tmax, tmin, rainMm}], source } or null if unavailable.
   */
  async getDailyHistory(latitude, longitude, startDate) {
    if (latitude == null || longitude == null || !startDate) return null;
    const start = isoDate(startDate);
    const yesterday = isoDate(Date.now() - DAY_MS);
    if (start > yesterday) return { days: [], source: 'none (sown today or in the future)' };

    const cacheKey = `wxhist:${Number(latitude).toFixed(3)}:${Number(longitude).toFixed(3)}:${start}:${yesterday}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) return cached;

    const byDate = new Map();
    const daily = 'temperature_2m_max,temperature_2m_min,precipitation_sum';
    const ingest = (d) => {
      (d?.time || []).forEach((date, i) => {
        const tmax = d.temperature_2m_max?.[i];
        const tmin = d.temperature_2m_min?.[i];
        if (tmax == null || tmin == null) return;
        byDate.set(date, { date, tmax, tmin, rainMm: d.precipitation_sum?.[i] ?? 0 });
      });
    };

    const archiveEnd = isoDate(Date.now() - 6 * DAY_MS);
    const sources = [];
    try {
      if (start <= archiveEnd) {
        const r = await axios.get(`${config.weatherApi.archiveUrl}/archive`, {
          params: { latitude, longitude, start_date: start, end_date: archiveEnd, daily, timezone: 'auto' },
          timeout: 15000,
        });
        ingest(r.data?.daily);
        sources.push('Open-Meteo historical archive');
      }
      // Recent days (archive lag): forecast API supports start/end dates in the recent past.
      const recentStart = start > archiveEnd ? start : isoDate(Date.now() - 10 * DAY_MS);
      const r2 = await axios.get(`${config.weatherApi.baseUrl}/forecast`, {
        params: { latitude, longitude, start_date: recentStart, end_date: yesterday, daily, timezone: 'auto' },
        timeout: 10000,
      });
      (r2.data?.daily?.time || []).forEach((date, i) => {
        if (byDate.has(date)) return;
        const d = r2.data.daily;
        if (d.temperature_2m_max?.[i] == null || d.temperature_2m_min?.[i] == null) return;
        byDate.set(date, { date, tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], rainMm: d.precipitation_sum?.[i] ?? 0 });
      });
      sources.push('Open-Meteo recent observations');
    } catch (err) {
      console.warn('[WeatherService] History request failed:', err.message);
      if (!byDate.size) return null;
    }

    const days = [...byDate.values()].filter((d) => d.date >= start && d.date <= yesterday)
      .sort((a, b) => a.date.localeCompare(b.date));
    const expected = Math.round((Date.parse(yesterday) - Date.parse(start)) / DAY_MS) + 1;
    const result = { days, expectedDays: expected, coverage: expected ? days.length / expected : 1, source: sources.join(' + ') };
    await cacheService.set(cacheKey, result, 6 * 3600);
    return result;
  }

  /** Seasonal summary since sowing: total rain and mean temperature. */
  summarise(history) {
    if (!history || !history.days.length) return null;
    const rain = history.days.reduce((s, d) => s + (d.rainMm || 0), 0);
    const meanT = history.days.reduce((s, d) => s + (d.tmax + d.tmin) / 2, 0) / history.days.length;
    return { totalRainMm: round1(rain), meanTempC: round1(meanT), days: history.days.length, coverage: history.coverage };
  }

  getUnavailableWeather(message) {
    return {
      status: 'DATA_UNAVAILABLE',
      current: null,
      hourlyNext24h: [],
      dailyForecast: [],
      agronomicAdvisory: null,
      gddSummary: null,
      message,
      timestamp: new Date().toISOString(),
    };
  }

  mapWmoCode(code) {
    if (code === undefined || code === null) return 'Unknown';
    if (code === 0) return 'Clear Sky';
    if (code === 1) return 'Mainly Clear';
    if (code === 2) return 'Partly Cloudy';
    if (code === 3) return 'Overcast';
    if (code >= 45 && code <= 48) return 'Foggy';
    if (code >= 51 && code <= 55) return 'Drizzle';
    if (code >= 56 && code <= 57) return 'Freezing Drizzle';
    if (code >= 61 && code <= 65) return 'Rain';
    if (code >= 66 && code <= 67) return 'Freezing Rain';
    if (code >= 71 && code <= 77) return 'Snow';
    if (code >= 80 && code <= 82) return 'Rain Showers';
    if (code >= 85 && code <= 86) return 'Snow Showers';
    if (code >= 95 && code <= 99) return 'Thunderstorm';
    return 'Unknown';
  }
}

module.exports = new WeatherService();
