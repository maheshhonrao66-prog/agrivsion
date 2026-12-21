import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  CloudSun, CloudRain, Sun, Wind, Droplets, Compass, 
  MapPin, RefreshCw, AlertTriangle, CheckCircle2, ShieldAlert,
  Calendar, Clock, Sunrise, Sunset, Eye, Gauge, Sparkles, Navigation
} from 'lucide-react';
import { 
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, 
  ResponsiveContainer, CartesianGrid, Area, ComposedChart 
} from 'recharts';
import { aiService } from '../services/api';
import { useFarm } from '../context/FarmContext';
import LoadingSpinner from '../components/LoadingSpinner';
import DataSourcePanel from '../components/DataSourcePanel';

const POPULAR_AGRO_REGIONS = [
  { name: 'Pune (Maharashtra)', lat: 18.5204, lon: 73.8567 },
  { name: 'Nashik (Vineyards / Onion)', lat: 19.9975, lon: 73.7898 },
  { name: 'Nagpur (Citrus Belt)', lat: 21.1458, lon: 79.0882 },
  { name: 'Indore (Soybean / Wheat)', lat: 22.7196, lon: 75.8577 },
  { name: 'Ludhiana (Grain Bowl)', lat: 30.9010, lon: 75.8573 },
  { name: 'Guntur (Chilli & Cotton)', lat: 16.3067, lon: 80.4365 },
  { name: 'Rajkot (Groundnut / Cotton)', lat: 22.3039, lon: 70.8022 },
  { name: 'Bengaluru (Horticulture)', lat: 12.9716, lon: 77.5946 },
];

export default function WeatherForecast() {
  const { selectedFarmId, farms } = useFarm();

  const [activeLocationType, setActiveLocationType] = useState('farm'); // 'farm' | 'gps' | 'preset' | 'search'
  const [customCoords, setCustomCoords] = useState(null);
  // Farm whose weather is shown. Asked for by id, so the server can locate a farm
  // saved without GPS from its village/district/state.
  const [farmTarget, setFarmTarget] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);
  const [activeChartTab, setActiveChartTab] = useState('temp'); // 'temp' | 'rain' | 'hourly'
  const [placeQuery, setPlaceQuery] = useState('');
  const [debouncedPlace, setDebouncedPlace] = useState('');

  // Start with the selected farm.
  useEffect(() => {
    if (selectedFarmId) {
      setFarmTarget(selectedFarmId);
      setCustomCoords(null);
      setActiveLocationType('farm');
    } else {
      setFarmTarget(null);
    }
  }, [selectedFarmId]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedPlace(placeQuery.trim()), 350);
    return () => clearTimeout(t);
  }, [placeQuery]);

  const { data: placesData, isFetching: placesLoading, isError: placesError } = useQuery({
    queryKey: ['places', debouncedPlace],
    queryFn: () => aiService.searchPlaces(debouncedPlace),
    enabled: debouncedPlace.length >= 2,
    staleTime: 24 * 3600 * 1000,
  });
  const places = placesData?.places || [];

  const handleSelectPlace = (p) => {
    setGpsError(null);
    setFarmTarget(null);
    setCustomCoords({ lat: p.latitude, lon: p.longitude, name: p.label });
    setActiveLocationType('search');
    setPlaceQuery('');
    setDebouncedPlace('');
  };

  // Request browser GPS
  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFarmTarget(null);
        setCustomCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          name: 'My Current Location (GPS Device)'
        });
        setActiveLocationType('gps');
        setGpsLoading(false);
      },
      (err) => {
        setGpsError('Unable to retrieve location. Please check location permissions.');
        setGpsLoading(false);
      },
      { timeout: 8000 }
    );
  };

  const handleSelectPreset = (preset) => {
    setFarmTarget(null);
    setCustomCoords({
      lat: preset.lat,
      lon: preset.lon,
      name: preset.name
    });
    setActiveLocationType('preset');
  };

  const handleSelectFarm = (f) => {
    setGpsError(null);
    setCustomCoords(null);
    setFarmTarget(f.id);
    setActiveLocationType('farm');
  };

  // Build query parameters
  const queryParams = customCoords
    ? { latitude: customCoords.lat, longitude: customCoords.lon, location: customCoords.name }
    : null;
  const hasTarget = Boolean(farmTarget || queryParams);

  const { data, isLoading: queryLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['weather-forecast-live', farmTarget, queryParams],
    queryFn: () => (farmTarget ? aiService.getWeather(farmTarget) : aiService.getWeather(queryParams)),
    enabled: hasTarget,
    refetchInterval: 10 * 60 * 1000, // 10 minutes
  });
  const isLoading = hasTarget && queryLoading;

  const weather = data?.weather;
  const current = weather?.current;
  const daily = weather?.dailyForecast || [];
  const hourly = weather?.hourlyNext24h || [];
  const advisory = weather?.agronomicAdvisory;

  // Chart data formatting
  const dailyChartData = daily.map(d => ({
    day: d.dayName,
    date: d.date ? d.date.slice(5) : '',
    tempMax: d.tempMaxC,
    tempMin: d.tempMinC,
    rainMm: d.rainfallMm,
    rainProb: d.rainProbPct,
    et0: d.et0Mm,
  }));

  const hourlyChartData = hourly.slice(0, 16).map(h => ({
    hour: h.hourLabel,
    temp: h.tempC,
    humidity: h.humidityPct,
    rainProb: h.rainProbPct,
  }));

  const getWeatherIcon = (cond) => {
    const c = (cond || '').toLowerCase();
    if (c.includes('rain') || c.includes('drizzle')) return <CloudRain className="w-8 h-8 text-sky-500" />;
    if (c.includes('cloud') || c.includes('overcast')) return <CloudSun className="w-8 h-8 text-amber-500" />;
    if (c.includes('clear') || c.includes('sun')) return <Sun className="w-8 h-8 text-amber-500 animate-spin-slow" />;
    return <CloudSun className="w-8 h-8 text-slate-500" />;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Location Bar & Header */}
      <div className="page-hero">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200">
                <Compass className="w-3 h-3" />
                Agro-Meteorological Intelligence
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Open-Meteo High-Resolution NWP</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-1 tracking-tight">
              7-Day Precision Agricultural Weather Forecast
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
              7-day forecast from Open-Meteo with spraying, irrigation (rain vs FAO-56 reference evapotranspiration) and heat/cold guidance.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{isFetching ? 'Refreshing...' : 'Live Sync'}</span>
            </button>
            <button
              onClick={handleUseGps}
              disabled={gpsLoading}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 border shadow-xs ${
                activeLocationType === 'gps'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
              }`}
            >
              <Navigation className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
              <span>{gpsLoading ? 'Detecting...' : 'Use My GPS'}</span>
            </button>
          </div>
        </div>

        {/* Location Picker Tabs */}
        <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>Location: {current?.locationName || customCoords?.name || 'none selected (search a place, use GPS, or pick a farm below)'}</span>
            </div>
            {current?.coordinates && (
              <span className="text-[11px] font-mono text-slate-400">
                {current.coordinates.latitude.toFixed(2)}°, {current.coordinates.longitude.toFixed(2)}°{current.elevation != null ? ` • ${Math.round(current.elevation)} m elevation` : ''}
              </span>
            )}
          </div>

          {/* Search any place in India */}
          <div className="relative max-w-md">
            <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              placeholder="Search any village, town or district in India"
              aria-label="Search a place in India"
              className="field-input w-full pl-8 text-xs"
            />
            {debouncedPlace.length >= 2 && placeQuery.trim().length >= 2 && (
              <div className="absolute z-20 mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lift max-h-72 overflow-y-auto">
                {placesLoading ? (
                  <div className="px-3 py-2 text-xs text-slate-500">Searching…</div>
                ) : placesError ? (
                  <div className="px-3 py-2 text-xs text-rose-700">Place search is unavailable right now. Try GPS instead.</div>
                ) : places.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-500">No place in India found for “{debouncedPlace}”. Try the district or taluka name.</div>
                ) : (
                  places.map((p) => (
                    <button
                      key={`${p.latitude},${p.longitude},${p.name}`}
                      type="button"
                      onClick={() => handleSelectPlace(p)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50 dark:hover:bg-slate-700 border-b last:border-b-0 border-slate-100 dark:border-slate-700"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{p.name}</span>
                      <span className="text-slate-500"> · {[p.district, p.state].filter(Boolean).join(', ')}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Quick Region Selector Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">Preset Zones:</span>
            {POPULAR_AGRO_REGIONS.map((region) => {
              const isActive = activeLocationType === 'preset' && customCoords?.name === region.name;
              return (
                <button
                  key={region.name}
                  onClick={() => handleSelectPreset(region)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border ${
                    isActive
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {region.name.split(' ')[0]}
                </button>
              );
            })}

            {farms?.length > 0 && (
              <>
                <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0 ml-2">My Farms:</span>
                {farms.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => handleSelectFarm(f)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border ${
                      activeLocationType === 'farm' && farmTarget === f.id
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-emerald-50/50 hover:bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    🚜 {f.name}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {gpsError && (
          <div className="mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{gpsError}</span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <LoadingSpinner message="Querying live Open-Meteo numerical weather satellites..." />
          <p className="text-xs text-slate-400">Aggregating 7-day high-resolution meteorological models</p>
        </div>
      ) : isError || !current ? (
        <div className="p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-3 shadow-sm">
          <CloudRain className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">{hasTarget ? 'Weather unavailable' : 'Choose a location'}</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {!hasTarget
              ? 'Search any village, town or district in India above, use your GPS, or add a farm under My Farms.'
              : (weather?.message || 'The weather service could not be reached. Try again in a moment.')}
          </p>
          {hasTarget && (
            <button
              onClick={() => refetch()}
              className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl"
            >
              Retry
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Hero Current Conditions Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Primary Temp & Condition Card */}
            <div className="lg:col-span-1 bg-white p-5 sm:p-6 rounded-xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-6">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Current Temperature</span>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                    Live
                  </span>
                </div>
                <div className="flex items-center gap-4 mt-3">
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                    {getWeatherIcon(current.condition)}
                  </div>
                  <div>
                    <div className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight">
                      {current.temperatureC}°<span className="text-2xl font-bold text-slate-400">C</span>
                    </div>
                    <div className="text-xs font-bold text-slate-600 mt-0.5">
                      {current.condition} • Feels like {current.apparentTempC}°C
                    </div>
                  </div>
                </div>
              </div>

              {/* Min/Max of Today */}
              {daily[0] && (
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Today's Peak</span>
                    <span className="text-base font-black text-rose-600">{daily[0].tempMaxC}°C</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Night Low</span>
                    <span className="text-base font-black text-sky-600">{daily[0].tempMinC}°C</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Rain Risk</span>
                    <span className="text-base font-black text-slate-900">{daily[0].rainProbPct}%</span>
                  </div>
                </div>
              )}
            </div>

            {/* Meteorological Grid Metrics */}
            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Humidity</span>
                  <Droplets className="w-4 h-4 text-sky-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{current.humidityPct}%</div>
                <p className="text-[11px] text-slate-500">Relative air moisture</p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Wind Speed</span>
                  <Wind className="w-4 h-4 text-teal-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{current.windSpeedKmh} <span className="text-xs font-normal text-slate-500">km/h</span></div>
                <p className="text-[11px] text-slate-500">{current.windDirectionDeg}° direction</p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Precipitation</span>
                  <CloudRain className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{current.rainfallMm} <span className="text-xs font-normal text-slate-500">mm</span></div>
                <p className="text-[11px] text-slate-500">Rainfall in past hour</p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">UV Index</span>
                  <Sun className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{current.uvIndex}</div>
                <p className="text-[11px] text-slate-500">
                  {current.uvIndex >= 8 ? 'Very High (Protect)' : current.uvIndex >= 6 ? 'High Radiation' : 'Moderate Radiation'}
                </p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Barometer</span>
                  <Gauge className="w-4 h-4 text-indigo-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{current.surfacePressureHpa} <span className="text-xs font-normal text-slate-500">hPa</span></div>
                <p className="text-[11px] text-slate-500">Surface pressure</p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Sunrise</span>
                  <Sunrise className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{daily[0]?.sunrise || '—'}</div>
                <p className="text-[11px] text-slate-500">First morning light</p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Sunset</span>
                  <Sunset className="w-4 h-4 text-orange-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">{daily[0]?.sunset || '—'}</div>
                <p className="text-[11px] text-slate-500">End of field daylight</p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">7-Day GDD</span>
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-2xl font-black text-emerald-800">
                  {weather.gddSummary?.sevenDayAccumulation ?? '—'} <span className="text-xs font-normal text-slate-500">GDD</span>
                </div>
                <p className="text-[11px] text-slate-500">Heat accumulation</p>
              </div>
            </div>
          </div>

          {/* Agronomic Decision Support Banner (Spraying & Irrigation) */}
          {advisory && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Spraying Window Card */}
              <div className={`p-5 rounded-xl border shadow-sm space-y-2 ${
                advisory.sprayingWindow?.score === 'Optimal'
                  ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                  : advisory.sprayingWindow?.score === 'Moderate'
                  ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                  : 'bg-rose-50/80 border-rose-200 text-rose-950'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/80">
                    🎯 Spraying Window
                  </span>
                  <span className={`text-xs font-bold ${
                    advisory.sprayingWindow?.score === 'Optimal' ? 'text-emerald-700' : advisory.sprayingWindow?.score === 'Moderate' ? 'text-amber-700' : 'text-rose-700'
                  }`}>
                    {advisory.sprayingWindow?.score}
                  </span>
                </div>
                <p className="text-xs font-semibold leading-relaxed">
                  {advisory.sprayingWindow?.advice}
                </p>
              </div>

              {/* Irrigation Advisory Card */}
              <div className="p-5 rounded-xl border bg-sky-50/80 border-sky-200 text-sky-950 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/80">
                    💧 Irrigation Action
                  </span>
                  <span className="text-xs font-bold text-sky-800">
                    {advisory.irrigationPlan?.status}
                  </span>
                </div>
                <p className="text-xs font-semibold leading-relaxed">
                  {advisory.irrigationPlan?.advice}
                </p>
                <div className="text-[11px] text-sky-800/80 pt-1 font-mono">
                  7-Day Rain: {advisory.irrigationPlan?.totalRain7dMm}mm vs Evapotranspiration: {advisory.irrigationPlan?.totalEt07dMm}mm
                </div>
              </div>

              {/* Thermal Stress Watch */}
              <div className="p-5 rounded-xl border bg-slate-50 border-slate-200 text-slate-900 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/80 text-slate-700">
                    🌡️ Crop Thermal Envelope
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    Range: {advisory.thermalAlerts?.lowestTempC}° - {advisory.thermalAlerts?.peakTempC}°C
                  </span>
                </div>
                <p className="text-xs font-semibold leading-relaxed text-slate-700">
                  {advisory.thermalAlerts?.advice}
                </p>
              </div>
            </div>
          )}

          {/* Interactive Trends Chart (7-Day & Hourly) */}
          <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {activeChartTab === 'temp' && '7-Day Temperature Dynamics (Max vs Min °C)'}
                  {activeChartTab === 'rain' && '7-Day Projected Precipitation (mm & Probability %)'}
                  {activeChartTab === 'hourly' && 'Next 16 Hours Temperature & Humidity Trajectory'}
                </h3>
                <p className="text-xs text-slate-500">
                  High-resolution meteorological forecast curve derived from global ensemble models.
                </p>
              </div>

              {/* Chart Tabs */}
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl text-xs font-bold">
                <button
                  onClick={() => setActiveChartTab('temp')}
                  className={`px-3 py-1.5 rounded-xl transition ${activeChartTab === 'temp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  🌡️ Temperature
                </button>
                <button
                  onClick={() => setActiveChartTab('rain')}
                  className={`px-3 py-1.5 rounded-xl transition ${activeChartTab === 'rain' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  🌧️ Rainfall & ET₀
                </button>
                <button
                  onClick={() => setActiveChartTab('hourly')}
                  className={`px-3 py-1.5 rounded-xl transition ${activeChartTab === 'hourly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  🕒 24h Hourly
                </button>
              </div>
            </div>

            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                {activeChartTab === 'temp' ? (
                  <ComposedChart data={dailyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="°" allowDecimals={false}
                      domain={[(min) => Math.floor(min - 3), (max) => Math.ceil(max + 3)]} />
                    <Tooltip
                      formatter={(val, name) => [`${val}°C`, name === 'tempMax' ? 'Max Day Temp' : 'Min Night Temp']}
                      contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', borderColor: '#e2e8f0', fontSize: '12px' }}
                    />
                    <Line isAnimationActive={false} type="monotone" dataKey="tempMax" stroke="#ef4444" strokeWidth={3} dot={{ r: 4 }} name="tempMax" />
                    <Line isAnimationActive={false} type="monotone" dataKey="tempMin" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} name="tempMin" />
                  </ComposedChart>
                ) : activeChartTab === 'rain' ? (
                  <ComposedChart data={dailyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} unit="mm" />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} unit="%" domain={[0, 100]} />
                    <Tooltip
                      formatter={(val, name) => [
                        name === 'rainMm' ? `${val} mm` : name === 'rainProb' ? `${val}%` : `${val} mm`,
                        name === 'rainMm' ? 'Rainfall Volume' : name === 'rainProb' ? 'Rain Probability' : 'Evapotranspiration (ET₀)'
                      ]}
                      contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', borderColor: '#e2e8f0', fontSize: '12px' }}
                    />
                    <Bar yAxisId="left" dataKey="rainMm" fill="#0284c7" radius={[6, 6, 0, 0]} name="rainMm" />
                    <Line yAxisId="right" isAnimationActive={false} type="monotone" dataKey="rainProb" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} name="rainProb" />
                    <Line yAxisId="left" isAnimationActive={false} type="monotone" dataKey="et0" stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 3" dot={{ r: 3 }} name="et0" />
                  </ComposedChart>
                ) : (
                  <ComposedChart data={hourlyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="°" />
                    <Tooltip
                      formatter={(val, name) => [name === 'temp' ? `${val}°C` : `${val}%`, name === 'temp' ? 'Temperature' : 'Humidity']}
                      contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', borderColor: '#e2e8f0', fontSize: '12px' }}
                    />
                    <Area isAnimationActive={false} type="monotone" dataKey="humidity" stroke="transparent" fill="#e0f2fe" fillOpacity={0.5} name="humidity" />
                    <Line isAnimationActive={false} type="monotone" dataKey="temp" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} name="temp" />
                  </ComposedChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* 7-Day Day-by-Day Forecast Cards */}
          <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <span>Complete 7-Day Agronomic Forecast Outlook</span>
              </h3>
              <span className="text-xs font-semibold text-slate-500">
                Updated hourly from Open-Meteo
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              {daily.map((day, idx) => (
                <div
                  key={day.date}
                  className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between space-y-3 ${
                    idx === 0
                      ? 'bg-emerald-50/70 border-emerald-300 ring-2 ring-emerald-500/20'
                      : 'bg-slate-50/70 border-slate-200/80 hover:bg-white hover:shadow-md'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-900">{day.dayName}</span>
                      <span className="text-[10px] font-mono text-slate-400">{day.date.slice(5)}</span>
                    </div>
                    <div className="py-2 flex justify-center">
                      {getWeatherIcon(day.condition)}
                    </div>
                    <div className="text-[11px] font-bold text-center text-slate-700 leading-tight">
                      {day.condition}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200/60 text-xs">
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-rose-600 font-extrabold">{day.tempMaxC}°</span>
                      <span className="text-slate-300">/</span>
                      <span className="text-sky-600 font-extrabold">{day.tempMinC}°C</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Rain Prob:</span>
                      <span className="font-bold text-slate-800">{day.rainProbPct}%</span>
                    </div>

                    {day.rainfallMm > 0 && (
                      <div className="flex items-center justify-between text-[11px] text-sky-700 font-bold bg-sky-100/70 px-1.5 py-0.5 rounded">
                        <span>Rain:</span>
                        <span>{day.rainfallMm} mm</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Wind:</span>
                      <span className="font-semibold text-slate-700">{day.windSpeedMaxKmh} km/h</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>ET₀:</span>
                      <span className="font-mono text-slate-700">{day.et0Mm} mm</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Model Provenance Card */}
          <DataSourcePanel
            title="Weather Model Architecture & Telemetry Provenance"
            modelName="Open-Meteo High-Resolution NWP (ECMWF & GFS Fusion)"
            algorithm="Numerical Weather Prediction + FAO-56 Penman-Monteith Evapotranspiration + Double-bounded GDD thermal accumulation"
            version="3.0.0"
            datasetSource="Open-Meteo Global Meteorological Forecast Grid & Copernicus Climate Data Store"
            agronomicSource="Food and Agriculture Organization (FAO-56) Irrigation & Crop Water Requirements"
          />
        </>
      )}
    </div>
  );
}

