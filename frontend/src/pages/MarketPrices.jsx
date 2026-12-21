import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Store, TrendingUp, TrendingDown, Minus, 
  MapPin, Calendar, HelpCircle, ShieldCheck, 
  Info, ChevronDown, ChevronUp, AlertCircle, ArrowUpRight, ArrowDownRight
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, ComposedChart } from 'recharts';
import { aiService } from '../services/api';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';

const COMMON_CROPS = [
  { name: 'Tomato', emoji: '🍅' },
  { name: 'Wheat', emoji: '🌾' },
  { name: 'Onion', emoji: '🧅' },
  { name: 'Soybean', emoji: '🌱' },
  { name: 'Cotton', emoji: '🌿' },
  { name: 'Maize', emoji: '🌽' },
  { name: 'Potato', emoji: '🥔' },
  { name: 'Sugarcane', emoji: '🎋' },
];

export default function MarketPrices() {
  const { farmContext } = useFarm();
  const { t } = useLanguage();
  
  const initialCrop = farmContext?.activeCrop?.cropName || 'Tomato';
  const [commodity, setCommodity] = useState(initialCrop);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  // 1. Fetch historical observations
  const { data: obsData, isLoading: isLoadingObs } = useQuery({
    queryKey: ['market-obs', commodity],
    queryFn: () => aiService.getMarketObservations(commodity),
  });

  // 2. Fetch econometric forecast trajectory
  const { data: forecastData, isLoading: isLoadingForecast } = useQuery({
    queryKey: ['market-forecast', commodity],
    queryFn: () => aiService.getMarketForecast(commodity),
    // While the server collects price history for this commodity, check back every 10 s.
    refetchInterval: (query) => (query.state.data?.forecast?.preparing ? 10000 : false),
  });

  const observations = obsData?.observations || [];
  const forecast = forecastData?.forecast;

  // Prepare chart data: past 30 days observed + next 14 days forecast
  const chartData = [];
  if (forecast?.observed_history) {
    forecast.observed_history.forEach((item) => {
      chartData.push({
        date: item.date ? item.date.slice(5) : '',
        observedPrice: item.price,
        forecastPrice: null,
        lowerBound: null,
        upperBound: null,
      });
    });
  }
  if (forecast?.forecast_trajectory) {
    forecast.forecast_trajectory.forEach((item) => {
      chartData.push({
        date: item.date ? item.date.slice(5) : '',
        observedPrice: null,
        forecastPrice: item.projected_price,
        lowerBound: item.lower_bound,
        upperBound: item.upper_bound,
      });
    });
  }

  // Find max modal price among mandis to highlight best selling option
  const maxMandiPrice = observations.length > 0 
    ? Math.max(...observations.map(o => Number(o.modal_price || 0)))
    : 0;

  const latestObs = forecast?.latest_observation || null;
  const currentPrice = forecast?.available === true
    ? (forecast.current_price_inr_per_quintal ?? forecast.currentModalPrice ?? null)
    : (latestObs?.modal_price ?? null);
  const currentPricePerKg = currentPrice ? (currentPrice / 100).toFixed(1) : null;
  const isTrendBullish = forecast?.trend_direction?.toLowerCase().includes('bullish') || 
                         forecast?.trend_direction?.toLowerCase().includes('upward') ||
                         forecast?.trend_direction?.toLowerCase().includes('rising');
  const isTrendBearish = forecast?.trend_direction?.toLowerCase().includes('bearish') || 
                         forecast?.trend_direction?.toLowerCase().includes('downward') ||
                         forecast?.trend_direction?.toLowerCase().includes('falling');

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="page-hero">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Market & Economics Intelligence
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Agmarknet (data.gov.in) mandi records</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              APMC Mandi Wholesale Rates & 14-Day Price Outlook
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Modal prices reported by APMC mandis, with a simple 14-day statistical trend when at least 8 days of records exist.
            </p>
          </div>

          {/* Commodity Dropdown */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600 uppercase">Crop:</label>
            <select
              value={commodity}
              onChange={(e) => setCommodity(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 text-slate-900 rounded-lg text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {COMMON_CROPS.map((c) => (
                <option key={c.name} value={c.name}>{c.emoji} {c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Crop Selector Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pt-4 border-t border-slate-100 mt-4 pb-1">
          {COMMON_CROPS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => setCommodity(c.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border flex items-center gap-1.5 ${
                commodity.toLowerCase() === c.name.toLowerCase()
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <span>{c.emoji}</span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Selling Advice Banner */}
      <div className={`p-4 rounded-xl border flex items-start gap-3.5 ${
        isTrendBullish 
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
          : isTrendBearish
          ? 'bg-amber-50/70 border-amber-200 text-amber-950'
          : 'bg-slate-50 border-slate-200 text-slate-900'
      }`}>
        <div className={`p-2 rounded-lg shrink-0 ${
          isTrendBullish ? 'bg-emerald-700 text-white' : isTrendBearish ? 'bg-amber-600 text-white' : 'bg-slate-600 text-white'
        }`}>
          {isTrendBullish ? <TrendingUp className="w-5 h-5" /> : isTrendBearish ? <TrendingDown className="w-5 h-5" /> : <Minus className="w-5 h-5" />}
        </div>
        <div className="flex-1 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded bg-white/80 border border-slate-200/50">
              Marketing Strategy for {commodity}
            </span>
            <span className="font-semibold">
              {isTrendBullish ? '📈 Prices Projecting Upward' : isTrendBearish ? '📉 Prices Easing' : '➡️ Stable Price Band'}
            </span>
          </div>
          <p className="mt-1 leading-relaxed text-slate-700">
            {forecast?.available !== true
              ? (forecast?.error || 'No market history is available for this commodity.')
              : isTrendBullish
              ? `Recent modal prices for ${commodity} show a rising trend. If you can store the produce safely, staggering sales may help - but check local mandi rates before deciding.`
              : isTrendBearish
              ? `Recent modal prices for ${commodity} are easing. Consider staggering sales rather than selling everything at once.`
              : `No clear trend in recent ${commodity} prices - the projected change is within normal day-to-day variation.`}
          </p>
          {forecast?.disclaimer && (
            <p className="mt-1 text-[11px] text-slate-500">{forecast.disclaimer}</p>
          )}
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Latest Modal Price</span>
            <Store className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {currentPrice === null ? 'Unavailable' : `₹${Number(currentPrice).toLocaleString('en-IN')}`}
          </div>
          <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
            <span>{currentPricePerKg === null ? 'No price record' : `₹${currentPricePerKg} / kg`}</span>
            {currentPrice !== null && (
              forecast?.available === true ? (
                <span className="text-slate-400 font-normal">
                  • per quintal, median of {forecast.observed_history?.[forecast.observed_history.length - 1]?.mandis ?? 'all'} mandis, {forecast.last_observation_date}
                </span>
              ) : (
                <span className="text-slate-400 font-normal">• per quintal{latestObs?.date ? `, ${latestObs.date}` : ''}{latestObs?.mandi ? `, ${latestObs.mandi}` : ''}</span>
              )
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">14-Day Price Outlook</span>
            <TrendingUp className="w-4 h-4 text-sky-600" />
          </div>
          <div className="flex items-center gap-2 mt-1">
            {isTrendBullish && <ArrowUpRight className="w-6 h-6 text-emerald-600" />}
            {isTrendBearish && <ArrowDownRight className="w-6 h-6 text-rose-600" />}
            {!isTrendBullish && !isTrendBearish && <Minus className="w-6 h-6 text-slate-500" />}
            <span className={`text-xl font-black ${
              isTrendBullish ? 'text-emerald-700' : isTrendBearish ? 'text-rose-700' : 'text-slate-700'
            }`}>
              {forecast?.available === true ? forecast.trend_direction : forecast?.preparing ? 'Collecting history…' : 'Unavailable'}
            </span>
          </div>
          <div className="text-xs text-slate-500">
            {forecast?.available === true
              ? `Linear trend on ${forecast.observed_days || forecast.distinct_days} days of observed prices (${forecast.scope || 'All India'})`
              : forecast?.preparing
              ? 'Fetching the last 30 days from Agmarknet; updates automatically'
              : 'Needs at least 8 days of records'}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Highest Mandi Realization</span>
            <ShieldCheck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700">
            {maxMandiPrice > 0 ? `₹${maxMandiPrice.toLocaleString('en-IN')}` : '—'}
          </div>
          <div className="text-xs text-slate-500">
            {maxMandiPrice > 0 ? 'Top modal rate across reporting mandis' : 'No mandi records'}
          </div>
        </div>
      </div>

      {/* Price Evolution Chart */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
              <span>Price Trajectory for {commodity}</span>
              <span className="text-xs font-normal text-slate-500 lowercase">(observed + 14 days projected)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Observed mandi modal prices; the dashed line is a linear-trend projection with a 95% prediction band.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-1.5 bg-emerald-600 rounded-full inline-block" />
              <span className="text-slate-700">Observed Rate</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-1.5 bg-sky-500 rounded-full inline-block" />
              <span className="text-slate-700">Forecast Curve</span>
            </div>
          </div>
        </div>

        {isLoadingForecast ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner message="Calculating econometric price series..." />
          </div>
        ) : chartData.length > 0 ? (
          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false}
                  domain={[(min) => Math.max(0, Math.floor((min - 100) / 100) * 100), (max) => Math.ceil((max + 100) / 100) * 100]} />
                <Tooltip
                  formatter={(value, name) => [`₹${value}/qtl`, name === 'observedPrice' ? 'Observed Rate' : 'Projected Rate']}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '11px' }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="upperBound" stroke="transparent" fill="#e0f2fe" fillOpacity={0.4} name="Upper Range" />
                <Line isAnimationActive={false} type="monotone" dataKey="observedPrice" stroke="#16a34a" strokeWidth={2.5} dot={{ r: 2 }} name="observedPrice" />
                <Line isAnimationActive={false} type="monotone" dataKey="forecastPrice" stroke="#0284c7" strokeWidth={2.5} strokeDasharray="4 4" dot={false} name="forecastPrice" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400">
            No price history available for {commodity}.
          </div>
        )}
      </div>

      {/* Model & Data Provenance Panel */}
      <DataSourcePanel
        title="How this price outlook is calculated"
        modelName="Linear price trend"
        algorithm={forecast?.model_metrics?.algorithm || 'OLS linear trend on daily median modal price, 95% prediction band'}
        datasetSource="Agmarknet daily mandi prices via data.gov.in (requires DATA_GOV_IN_API_KEY on the server)"
      />
    </div>
  );
}
