import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Sprout, ShieldAlert, TrendingUp, Store, 
  Calendar, ArrowRight, CheckCircle2, AlertTriangle, 
  AlertCircle, Droplets, CloudSun, Wind, 
  Activity, Camera, Bot, Sparkles, Plus, 
  ChevronRight, ExternalLink, HelpCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService, farmService } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import WeatherCard from '../components/WeatherCard';
import ConfidenceIndicator from '../components/ConfidenceIndicator';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Dashboard() {
  const { user } = useAuth();
  const { selectedFarmId, farmContext, selectedFarm, farms } = useFarm();
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  // 1. Fetch Copilot Guidance from Decision Engine
  const { data: copilotData, isLoading: isLoadingCopilot } = useQuery({
    queryKey: ['copilot', selectedFarmId],
    queryFn: () => aiService.getCopilot(selectedFarmId),
    enabled: !!selectedFarmId,
    staleTime: 60000,
  });

  // 2. Fetch Live Weather for Farm
  const { data: weatherData, isLoading: isLoadingWeather } = useQuery({
    queryKey: ['weather', selectedFarmId],
    queryFn: () => aiService.getWeather(selectedFarmId),
    enabled: !!selectedFarmId,
    staleTime: 300000,
  });

  // 3. Fetch Tasks
  const { data: tasksData, isLoading: isLoadingTasks } = useQuery({
    queryKey: ['tasks', selectedFarmId],
    queryFn: () => farmService.getTasks(selectedFarmId),
    enabled: !!selectedFarmId,
  });

  // 4. Fetch Reports / Recent Scans
  const { data: reportsData } = useQuery({
    queryKey: ['reports', selectedFarmId],
    queryFn: () => farmService.getReports(selectedFarmId),
    enabled: !!selectedFarmId,
  });

  // 5. Fetch Market Benchmark for active crop
  const activeCropName = farmContext?.activeCrop?.cropName || '';
  const { data: marketData } = useQuery({
    queryKey: ['market-forecast', activeCropName],
    queryFn: () => aiService.getMarketForecast(activeCropName).catch(() => null),
    enabled: Boolean(activeCropName),
    staleTime: 300000,
  });

  const weather = weatherData?.weather;
  const copilot = copilotData?.copilot;
  const tasks = tasksData?.tasks || [];
  const parseJson = (v) => { if (!v) return {}; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch { return {}; } };
  const reports = (reportsData?.predictionHistory || []).filter((r) => ['disease', 'weed'].includes(r.module_type));
  const activeCrop = farmContext?.activeCrop;
  const soil = farmContext?.soil;
  const forecast = marketData?.forecast;
  const latestPrice = forecast?.latest_observation;
  const completeness = farmContext?.contextCompleteness?.scorePct;
  const todayRain = weather?.dailyForecast?.[0];

  const pendingTasks = tasks.filter((t) => t.status !== 'completed');

  return (
    <div className="space-y-6">
      {/* 1. Executive Farm Overview Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Precision AgTech Command Center
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">
                {selectedFarm?.latitude != null ? `${Number(selectedFarm.latitude).toFixed(4)}°, ${Number(selectedFarm.longitude).toFixed(4)}°` : 'No coordinates set'}
              </span>
            </div>

            <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span>{selectedFarm?.name || (farms?.length ? 'Select a farm' : 'Welcome to AgriVision')}</span>
              {selectedFarm?.location_name && (
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                  {selectedFarm.location_name}
                </span>
              )}
            </h1>

            <p className="text-xs text-slate-500 max-w-2xl">
              {farms?.length ? 'Today\'s weather, tasks and recommendations for your farm.' : 'Add your first farm to get weather, crop and fertilizer guidance for its location.'}
            </p>
          </div>

          {/* Quick Context Stats & Actions */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <Link
              to="/farms"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors"
            >
              <span>Manage Holdings</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <Link
              to="/crop-health/scan"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Launch Crop Scan</span>
            </Link>
          </div>
        </div>

        {/* Sub-strip with Soil & Active Crop pill */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Active Crop:</span>
              {activeCrop ? (
                <span className="font-bold text-slate-900 bg-emerald-50 text-emerald-900 px-2 py-0.5 rounded border border-emerald-200">
                  {activeCrop.cropName}{activeCrop.growthStage ? ` (${activeCrop.growthStage})` : ''}{activeCrop.areaAcres != null ? ` • ${activeCrop.areaAcres} acres` : ''}
                </span>
              ) : (
                <Link to="/farms" className="text-amber-700 font-semibold hover:underline flex items-center gap-1">
                  <span>No crop assigned</span>
                  <Plus className="w-3 h-3" />
                </Link>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Soil Health:</span>
              {soil ? (
                <span className="font-semibold text-slate-700">
                  pH {soil.pH ?? '—'} • N {soil.nitrogen ?? '—'} kg/ha
                </span>
              ) : (
                <Link to="/farms" className="text-slate-500 hover:underline">
                  Awaiting Soil Test Card
                </Link>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Irrigation:</span>
              <span className="font-semibold text-slate-700">
                {selectedFarm?.irrigation_type || '—'}
              </span>
            </div>
          </div>


        </div>
      </div>

      {/* 2. Top Executive Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Farm Health Index */}
        <MetricCard
          title="Farm profile completeness"
          value={completeness != null ? completeness : '—'}
          unit={completeness != null ? '%' : ''}
          subtitle="Location, soil test and active crop on file"
          icon={Activity}
          status={completeness == null ? 'neutral' : completeness >= 80 ? 'healthy' : 'warning'}
        />

        {/* Metric 2: Active Crop Phenology */}
        {activeCrop ? (
          <MetricCard
            title="Active Crop & Stage"
            value={activeCrop.cropName}
            unit={activeCrop.growthStage ? `(${activeCrop.growthStage})` : ''}
            subtitle={activeCrop.sowingDate ? `Sown ${String(activeCrop.sowingDate).slice(0, 10)}${activeCrop.daysSinceSowing != null ? ` • ${activeCrop.daysSinceSowing} days` : ''}` : 'Sowing date not recorded'}
            icon={Sprout}
            status="healthy"
          />
        ) : (
          <MetricCard
            title="Active Crop & Stage"
            isAwaiting={true}
            awaitingText="No Crop Registered"
            actionText="Register Crop"
            onAction={() => navigate('/farms')}
            icon={Sprout}
          />
        )}

        {/* Metric 3: Water & Evapotranspiration */}
        <MetricCard
          title="Rain today"
          value={todayRain ? `${todayRain.rainProbPct ?? '—'}%` : '—'}
          unit={todayRain ? 'chance' : ''}
          subtitle={todayRain ? `${todayRain.rainfallMm ?? 0} mm forecast${todayRain.et0Mm != null ? ` • ET₀ ${todayRain.et0Mm} mm` : ''}` : 'Weather unavailable'}
          icon={Droplets}
          status="neutral"
        />

        {/* Metric 4: Benchmark APMC Mandi Rate */}
        {latestPrice ? (
          <MetricCard
            title={`Mandi price (${activeCropName})`}
            value={`₹${Number(latestPrice.modal_price).toLocaleString('en-IN')}`}
            unit="/qtl"
            subtitle={`${latestPrice.mandi}, ${latestPrice.date}${forecast.available && forecast.trend_direction ? ` • trend ${forecast.trend_direction}` : ''}`}
            icon={Store}
            status="neutral"
          />
        ) : (
          <MetricCard
            title={activeCropName ? `Mandi price (${activeCropName})` : 'Mandi price'}
            isAwaiting={true}
            awaitingText={activeCropName ? (forecast?.error || 'No recent price records') : 'Add a crop to track prices'}
            icon={Store}
          />
        )}
      </div>

      {/* 3. Main Dashboard Intelligence Layout (2-column desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2/3): Priorities, Vision Detections, Agrometeorology */}
        <div className="lg:col-span-2 space-y-6">
          {/* Priority Copilot Recommendations */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    Priority Copilot Recommendations
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Rule-based guidance from your soil test, forecast, crop stage and tasks; each item shows its source.
                  </p>
                </div>
              </div>

              <Link
                to="/calendar"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1"
              >
                <span>Calendar</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {isLoadingCopilot ? (
              <div className="py-8 flex justify-center">
                <LoadingSpinner message="Evaluating farm context and agro-climatic parameters..." />
              </div>
            ) : copilot?.recommendations && copilot.recommendations.length > 0 ? (
              <div className="space-y-3">
                {copilot.recommendations.map((rec) => {
                  const isUrgent = rec.priority === 'urgent';
                  return (
                    <div
                      key={rec.id}
                      className={`p-4 rounded-xl border transition-all ${
                        isUrgent
                          ? 'bg-rose-50/50 border-rose-200'
                          : 'bg-slate-50/60 border-slate-200/70 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <StatusBadge
                              status={isUrgent ? 'attention' : 'info'}
                              label={isUrgent ? 'URGENT ATTENTION' : (rec.priority || 'SCHEDULED').toUpperCase()}
                              size="sm"
                            />
                            <h3 className="text-xs font-bold text-slate-900">{rec.title}</h3>
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed font-medium">
                            {rec.action}
                          </p>
                          {rec.rationale && (
                            <p className="text-[11px] text-slate-500 italic">
                              Rationale: {rec.rationale}
                            </p>
                          )}
                        </div>

                        {rec.actionLink && (
                          <Link
                            to={rec.actionLink}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg shrink-0 shadow-2xs"
                          >
                            <span>Execute</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1" />
                <div className="font-semibold text-slate-700">{selectedFarmId ? 'Nothing urgent today' : 'No farm selected'}</div>
                <p>{selectedFarmId ? 'No weather, crop or task items need attention right now.' : 'Add a farm to see daily recommendations.'}</p>
              </div>
            )}
          </div>

          {/* Recent AI Vision Scans & Diagnostics */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Recent Crop Health Diagnostics
                </h2>
              </div>
              <Link
                to="/crop-health/scan"
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                + New Crop Scan
              </Link>
            </div>

            {reports.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {reports.slice(0, 3).map((item, idx) => {
                  const result = parseJson(item.prediction_output_json);
                  const title = item.module_type === 'weed'
                    ? `Vegetation cover ${result.vegetation_cover_pct ?? '—'}%`
                    : (result.common_name || (result.detected_disease || '').replace(/___/g, ' - ').replace(/_/g, ' ') || 'Leaf scan');

                  return (
                    <div key={item.id || idx} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-600">
                          📷
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 capitalize">{title}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {item.created_at ? new Date(item.created_at).toLocaleDateString() : ''} • {item.module_type === 'weed' ? 'Cover estimate' : 'Leaf classifier'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.confidence_score != null && (
                          <ConfidenceIndicator score={Number(item.confidence_score)} compact={true} />
                        )}
                        <Link
                          to="/reports"
                          className="text-slate-400 hover:text-slate-600 p-1"
                          title="View Audit Record"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-2">
                <Camera className="w-7 h-7 text-slate-300 mx-auto" />
                <div className="text-xs font-semibold text-slate-700">Awaiting First Field Diagnostic</div>
                <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                  Photograph a single leaf to check it against the leaf-disease classifier.
                </p>
                <div className="pt-2">
                  <Link
                    to="/crop-health/scan"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs hover:bg-emerald-800 transition-colors"
                  >
                    <span>Launch Vision Diagnostic</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Agrometeorology Widget */}
          <WeatherCard weather={weather} isLoading={isLoadingWeather} />
        </div>

        {/* Right Column (1/3): Upcoming Tasks, Soil Card Snapshot, Direct Tools */}
        <div className="space-y-6">
          {/* Upcoming Field Operations */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-600" />
                <span>Field Operations</span>
              </h3>
              <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 px-1.5 py-0.2 rounded font-bold">
                {pendingTasks.length} Pending
              </span>
            </div>

            {pendingTasks.length > 0 ? (
              <div className="space-y-2.5">
                {pendingTasks.slice(0, 4).map((task) => (
                  <div
                    key={task.id}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 truncate">{task.title}</span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {task.due_date}
                      </span>
                    </div>
                    {task.description && (
                      <p className="text-[11px] text-slate-500 line-clamp-1">{task.description}</p>
                    )}
                  </div>
                ))}
                <Link
                  to="/calendar"
                  className="block text-center text-xs font-semibold text-emerald-700 hover:underline pt-1"
                >
                  View Full Operations Schedule →
                </Link>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                No pending tasks for this week.
              </div>
            )}
          </div>

          {/* Soil Nutrient Snapshot */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-emerald-700" />
                <span>Soil Fertility Balance</span>
              </h3>
              <Link to="/farms" className="text-[11px] font-semibold text-emerald-700 hover:underline">
                Edit
              </Link>
            </div>

            {soil ? (
              <div className="space-y-1.5 text-xs">
                {[
                  ['Available nitrogen (N)', soil.nitrogen, 'kg/ha'],
                  ['Available phosphorus (P)', soil.phosphorus, 'kg/ha'],
                  ['Available potassium (K)', soil.potassium, 'kg/ha'],
                  ['pH', soil.pH, ''],
                  ['Organic carbon', soil.organic_carbon ?? soil.organicCarbon, '%'],
                ].map(([label, v, unit]) => (
                  <div key={label} className="flex justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">{label}</span>
                    <span className="font-mono font-bold text-slate-900">{v != null ? `${v} ${unit}` : 'not recorded'}</span>
                  </div>
                ))}
                <div className="pt-2 text-[11px] text-slate-400 border-t border-slate-100">
                  Soil test dated {String(soil.sampleDate || '').slice(0, 10) || 'unknown'}
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 space-y-2">
                <p>No soil test recorded for this farm.</p>
                <Link
                  to="/farms"
                  className="inline-block px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold transition"
                >
                  Enter Soil Record
                </Link>
              </div>
            )}
          </div>

          {/* Quick Precision Ag Tool Launchers */}
          <div className="bg-slate-50/80 rounded-xl border border-slate-200/90 p-4 space-y-2 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
              AgriTech Suites
            </span>

            <Link
              to="/crop-intelligence/crop-recommendation"
              className="flex items-center justify-between p-2.5 bg-white hover:bg-slate-100/80 rounded-lg border border-slate-200/70 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Sprout className="w-4 h-4 text-emerald-700" />
                <span className="font-semibold text-slate-800">Crop Suitability Model</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>

            <Link
              to="/crop-intelligence/fertilizer"
              className="flex items-center justify-between p-2.5 bg-white hover:bg-slate-100/80 rounded-lg border border-slate-200/70 transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs">🧪</span>
                <span className="font-semibold text-slate-800">Fertilizer Requirement Guide</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>

            <Link
              to="/market/prices"
              className="flex items-center justify-between p-2.5 bg-white hover:bg-slate-100/80 rounded-lg border border-slate-200/70 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-amber-700" />
                <span className="font-semibold text-slate-800">Mandi Price Trajectory</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>

            <Link
              to="/assistant"
              className="flex items-center justify-between p-2.5 bg-emerald-800 text-white rounded-lg transition-colors shadow-2xs"
            >
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4" />
                <span className="font-semibold">Ask AgriVision Copilot</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 opacity-80" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
