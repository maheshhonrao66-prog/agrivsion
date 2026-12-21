import React from 'react';
import { Link } from 'react-router-dom';
import { 
  CloudSun, Droplets, Wind, Thermometer, 
  CloudRain, AlertTriangle, ShieldCheck, Sun, CloudFog, ArrowRight
} from 'lucide-react';

/**
 * WeatherCard - Precision Agrometeorological Intelligence Card
 * Displays station temperature, precipitation, humidity, wind, and irrigation advice.
 * Reverts to a clean "Weather data unavailable" state when real data is not available.
 */
export default function WeatherCard({ weather, isLoading = false, className = '' }) {
  if (isLoading) {
    return (
      <div className={`p-5 bg-white rounded-2xl border border-slate-200/80 shadow-card animate-pulse space-y-3 ${className}`}>
        <div className="h-4 w-32 bg-slate-100 rounded" />
        <div className="h-8 w-24 bg-slate-100 rounded" />
        <div className="grid grid-cols-3 gap-2 pt-2">
          <div className="h-10 bg-slate-50 rounded" />
          <div className="h-10 bg-slate-50 rounded" />
          <div className="h-10 bg-slate-50 rounded" />
        </div>
      </div>
    );
  }

  const current = weather?.current;

  if (!current) {
    return (
      <div className={`p-5 bg-white rounded-2xl border border-slate-200/80 shadow-card space-y-2 text-center py-8 ${className}`}>
        <CloudSun className="w-8 h-8 text-slate-300 mx-auto" />
        <div className="text-xs font-semibold text-slate-700">Live weather unavailable</div>
        <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
          {weather?.message || 'Select a farm, or add one under My Farms (village and district are enough).'}
        </p>
        <Link to="/weather" className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline">
          Check weather for any place in India <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    );
  }

  const rainfall = current.rainfallMm;
  const windSpeed = current.windSpeedKmh;
  const plan = weather?.agronomicAdvisory?.irrigationPlan;
  const isRainForecast = plan?.status === 'Hold Irrigation';

  return (
    <div className={`p-5 bg-white rounded-2xl border border-slate-200/80 shadow-card space-y-4 ${className}`}>
      <div className="flex items-start justify-between">
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Current weather
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
              {current.temperatureC}°C
            </span>
            <span className="text-xs font-medium text-slate-500 capitalize">
              {current.condition || ''}
            </span>
          </div>
        </div>

        <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-100 text-sky-700 flex items-center justify-center">
          {isRainForecast ? (
            <CloudRain className="w-5 h-5 text-sky-600" />
          ) : (
            <CloudSun className="w-5 h-5 text-amber-500" />
          )}
        </div>
      </div>

      {/* Grid of Weather Metrics */}
      <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
          <div className="flex items-center gap-1 text-[11px] text-slate-500 mb-0.5">
            <Droplets className="w-3.5 h-3.5 text-blue-500" />
            <span>Humidity</span>
          </div>
          <div className="font-bold text-slate-800">{current.humidityPct}%</div>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
          <div className="flex items-center gap-1 text-[11px] text-slate-500 mb-0.5">
            <CloudRain className="w-3.5 h-3.5 text-sky-500" />
            <span>Rainfall</span>
          </div>
          <div className="font-bold text-slate-800">{rainfall ?? '—'} mm</div>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
          <div className="flex items-center gap-1 text-[11px] text-slate-500 mb-0.5">
            <Wind className="w-3.5 h-3.5 text-teal-500" />
            <span>Wind</span>
          </div>
          <div className="font-bold text-slate-800">{windSpeed ?? '—'} km/h</div>
        </div>
      </div>

      {/* Irrigation Recommendation Pill */}
      <div
        className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
          isRainForecast
            ? 'bg-amber-50 text-amber-900 border-amber-200'
            : 'bg-emerald-50 text-emerald-900 border-emerald-200'
        }`}
      >
        <span className="text-base">{isRainForecast ? '🌧️' : '💧'}</span>
        <div className="min-w-0 flex-1 leading-snug">
          <span className="font-semibold block">
            {plan?.status || 'Irrigation'}
          </span>
          <span className="text-[11px] opacity-90 block">
            {plan?.advice || 'No 7-day forecast available.'} Check soil moisture before irrigating.
          </span>
        </div>
      </div>

      <div className="pt-1 flex justify-end">
        <Link
          to="/weather"
          className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 transition"
        >
          <span>View 7-Day Live Forecast</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
