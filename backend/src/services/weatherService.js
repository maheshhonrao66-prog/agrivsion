const axios = require('axios');
const db = require('../db');
const cacheService = require('./cacheService');

class WeatherService {
  /**
   * Universal weather fetcher supporting farm IDs, explicit coordinates, or GPS geolocation
   * @param {Object} options
   * @param {string} [options.farmId]
   * @param {number} [options.latitude]
   * @param {number} [options.longitude]
   * @param {string} [options.locationName]
   */
  async getWeather({ farmId, latitude, longitude, locationName } = {}) {
    let lat = latitude;
    let lon = longitude;
    let resolvedName = locationName || 'Regional Agro-Zone';

    // 1. Resolve coordinates from database if farmId is provided
    if (farmId) {
      try {
        const farmRes = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
        if (farmRes.rows && farmRes.rows.length > 0) {
          const farm = farmRes.rows[0];
          if (farm.latitude && farm.longitude && (lat == null || lon == null)) {
            lat = parseFloat(farm.latitude);
            lon = parseFloat(farm.longitude);
          }
          if (farm.name) {
            resolvedName = `${farm.name}${farm.district ? ` (${farm.district}, ${farm.state || ''})` : ''}`;
          }
        }
      } catch (err) {
        console.warn('[WeatherService] Farm DB lookup warning:', err.message);
      }
    }

    // Default to Pune / Maharashtra agricultural zone if no coordinates specified
    if (lat == null || isNaN(lat)) lat = 18.5204;
    if (lon == null || isNaN(lon)) lon = 73.8567;

    const cacheKey = `weather:${lat.toFixed(3)}:${lon.toFixed(3)}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) return cached;

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,uv_index,surface_pressure` +
        `&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,et0_fao_evapotranspiration,sunrise,sunset` +
        `&timezone=auto`;

      const response = await axios.get(url, { timeout: 4500 });
      const data = response.data;

      if (!data.current || data.current.temperature_2m == null) {
        return this.getUnavailableWeather('Weather provider response missing required meteorological fields.');
      }

      // 1. Current Conditions
      const current = {
        temperatureC: Math.round(data.current.temperature_2m),
        apparentTempC: Math.round(data.current.apparent_temperature ?? data.current.temperature_2m),
        humidityPct: Math.round(data.current.relative_humidity_2m),
        rainfallMm: Math.round((data.current.precipitation ?? 0) * 10) / 10,
        windSpeedKmh: Math.round(data.current.wind_speed_10m),
        windDirectionDeg: data.current.wind_direction_10m ?? 0,
        uvIndex: data.current.uv_index != null ? Math.round(data.current.uv_index * 10) / 10 : 0,
        surfacePressureHpa: data.current.surface_pressure ? Math.round(data.current.surface_pressure) : 1013,
        condition: this.mapWmoCode(data.current.weather_code),
        weatherCode: data.current.weather_code ?? 0,
        locationName: resolvedName,
        farmName: resolvedName,
        coordinates: { latitude: lat, longitude: lon },
        elevation: data.elevation ?? 560
      };

      // 2. Next 24 Hours Hourly Trajectory
      const hourlyNext24h = [];
      const hourly = data.hourly || {};
      const hTimes = hourly.time || [];
      const nowIso = new Date().toISOString().slice(0, 13); // Match YYYY-MM-DDTHH
      let startIdx = hTimes.findIndex(t => t.startsWith(nowIso));
      if (startIdx === -1) startIdx = 0;

      for (let i = startIdx; i < Math.min(startIdx + 24, hTimes.length); i++) {
        const timeStr = hTimes[i];
        const dateObj = new Date(timeStr);
        const hourLabel = dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

        hourlyNext24h.push({
          time: timeStr,
          hourLabel,
          tempC: Math.round(hourly.temperature_2m?.[i] ?? 0),
          humidityPct: Math.round(hourly.relative_humidity_2m?.[i] ?? 0),
          rainProbPct: hourly.precipitation_probability?.[i] ?? 0,
          windSpeedKmh: Math.round(hourly.wind_speed_10m?.[i] ?? 0),
          condition: this.mapWmoCode(hourly.weather_code?.[i]),
          weatherCode: hourly.weather_code?.[i] ?? 0
        });
      }

      // 3. Full 7-Day Day-by-Day Forecast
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

        const meanT = (maxT + minT) / 2.0;
        const gdd = Math.max(0, Math.round((meanT - 10.0) * 10) / 10); // Base 10°C
        totalGdd += gdd;

        const rainMm = daily.precipitation_sum?.[i] != null ? Math.round(daily.precipitation_sum[i] * 10) / 10 : 0;
        total7dRain += rainMm;

        const et0 = daily.et0_fao_evapotranspiration?.[i] != null ? Math.round(daily.et0_fao_evapotranspiration[i] * 10) / 10 : 4.5;
        total7dEt0 += et0;

        const dateObj = new Date(dates[i]);
        const dayName = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dateObj.toLocaleDateString('en-US', { weekday: 'short' });

        dailyForecast.push({
          date: dates[i],
          dayName,
          tempMaxC: Math.round(maxT),
          tempMinC: Math.round(minT),
          rainProbPct: daily.precipitation_probability_max?.[i] ?? 0,
          rainfallMm: rainMm,
          windSpeedMaxKmh: daily.wind_speed_10m_max?.[i] != null ? Math.round(daily.wind_speed_10m_max[i]) : 12,
          uvIndexMax: daily.uv_index_max?.[i] != null ? Math.round(daily.uv_index_max[i] * 10) / 10 : 6.0,
          et0Mm: et0,
          condition: this.mapWmoCode(daily.weather_code?.[i]),
          weatherCode: daily.weather_code?.[i] ?? 0,
          sunrise: daily.sunrise?.[i] ? daily.sunrise[i].slice(11, 16) : '06:15',
          sunset: daily.sunset?.[i] ? daily.sunset[i].slice(11, 16) : '18:05',
          gdd
        });
      }

      // 4. Synthesize Agricultural Advisory
      const todayForecast = dailyForecast[0] || {};
      const maxWindToday = current.windSpeedKmh;
      const rainRiskToday = todayForecast.rainProbPct ?? 0;

      // 4.1 Spraying Window
      let sprayingScore = "Optimal";
      let sprayingAdvice = "Wind speed and atmospheric conditions are ideal for foliar nutrition and pest spraying.";
      if (maxWindToday > 20 || rainRiskToday > 45) {
        sprayingScore = "Unfavorable";
        sprayingAdvice = `High drift hazard (wind: ${maxWindToday} km/h) or wash-off risk (${rainRiskToday}% rain chance). Delay chemical sprays.`;
      } else if (maxWindToday > 14 || rainRiskToday > 25) {
        sprayingScore = "Moderate";
        sprayingAdvice = "Early morning spraying recommended before midday winds accelerate.";
      }

      // 4.2 Irrigation Guidance
      let irrigationStatus = "Irrigate as Planned";
      let irrigationAdvice = "Atmospheric evaporative demand is moderate. Maintain scheduled crop fertigation.";
      if (total7dRain > 25) {
        irrigationStatus = "Hold Irrigation";
        irrigationAdvice = `Cumulative 7-day rainfall of ${total7dRain.toFixed(1)} mm forecasted. Pause automated irrigation to prevent waterlogging.`;
      } else if (total7dEt0 > 30 && total7dRain < 5) {
        irrigationStatus = "Increase Irrigation";
        irrigationAdvice = `High cumulative evapotranspiration (${total7dEt0.toFixed(1)} mm) with negligible rainfall. Supplement soil moisture by 15-20%.`;
      }

      // 4.3 Thermal Stress Alerts
      const peakTemp = Math.max(...dailyForecast.map(d => d.tempMaxC));
      const lowestTemp = Math.min(...dailyForecast.map(d => d.tempMinC));
      let thermalAlert = "Thermal conditions within normal physiological range.";
      if (peakTemp >= 38) {
        thermalAlert = `High Heat Stress Alert (${peakTemp}°C peak expected). Increase irrigation frequency and avoid midday vegetative stress.`;
      } else if (lowestTemp <= 8) {
        thermalAlert = `Chilling Injury Alert (${lowestTemp}°C minimum). Protect tender nursery seedlings with mulching or night smoke.`;
      }

      const weatherResult = {
        status: 'ANALYSIS_COMPLETE',
        current,
        hourlyNext24h,
        dailyForecast,
        agronomicAdvisory: {
          sprayingWindow: {
            score: sprayingScore,
            suitable: sprayingScore !== "Unfavorable",
            advice: sprayingAdvice
          },
          irrigationPlan: {
            status: irrigationStatus,
            advice: irrigationAdvice,
            totalRain7dMm: Math.round(total7dRain * 10) / 10,
            totalEt07dMm: Math.round(total7dEt0 * 10) / 10
          },
          thermalAlerts: {
            peakTempC: peakTemp,
            lowestTempC: lowestTemp,
            advice: thermalAlert
          }
        },
        gddSummary: dailyForecast.length ? {
          sevenDayAccumulation: Math.round(totalGdd * 10) / 10,
          dailyRate: Math.round((totalGdd / dailyForecast.length) * 10) / 10,
          baseTempC: 10.0
        } : null,
        source: 'Open-Meteo High-Resolution Numerical Weather Prediction',
        timestamp: new Date().toISOString()
      };

      await cacheService.set(cacheKey, weatherResult, 600); // 10 minutes cache
      return weatherResult;
    } catch (apiErr) {
      console.warn('[WeatherService] Live API request failed:', apiErr.message);
      return this.getUnavailableWeather(`Live weather provider unavailable: ${apiErr.message}`);
    }
  }

  /**
   * Backwards compatible method for existing farmId calls
   */
  async getWeatherForFarm(farmId) {
    return this.getWeather({ farmId });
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
    if (code === undefined || code === null) return 'Partly Cloudy';
    if (code === 0) return 'Clear Sky';
    if (code === 1) return 'Mainly Clear';
    if (code === 2) return 'Partly Cloudy';
    if (code === 3) return 'Overcast';
    if (code >= 45 && code <= 48) return 'Foggy';
    if (code >= 51 && code <= 55) return 'Drizzle';
    if (code >= 56 && code <= 57) return 'Freezing Drizzle';
    if (code >= 61 && code <= 65) return 'Rain Showers';
    if (code >= 66 && code <= 67) return 'Freezing Rain';
    if (code >= 71 && code <= 77) return 'Snow Fall';
    if (code >= 80 && code <= 82) return 'Heavy Rain Showers';
    if (code >= 85 && code <= 86) return 'Snow Showers';
    if (code >= 95 && code <= 99) return 'Thunderstorm';
    return 'Partly Cloudy';
  }
}

module.exports = new WeatherService();
