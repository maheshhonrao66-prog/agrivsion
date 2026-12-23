import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sprout, Store, Calendar, ArrowRight, CheckCircle2,
  Droplets, Activity, Camera, Bot, Sparkles, Plus,
  ChevronRight, MapPin, FlaskConical, Bug, Leaf, HeartPulse, Navigation,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFarm } from '../context/FarmContext';
import { aiService, farmService } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import WeatherCard from '../components/WeatherCard';
import ConfidenceIndicator from '../components/ConfidenceIndicator';
import LoadingSpinner from '../components/LoadingSpinner';

const parseJson = (v) => {
  if (!v) return {};
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return {}; }
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const SCAN_META = {
  disease: { icon: HeartPulse, label: 'Leaf disease check', tint: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300' },
  pest: { icon: Bug, label: 'Pest identification', tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  weed: { icon: Leaf, label: 'Vegetation cover', tint: 'bg-forest-50 text-forest-700 dark:bg-forest-950/50 dark:text-forest-300' },
};

function scanTitle(item) {
  const result = parseJson(item.prediction_output_json);
  if (item.module_type === 'weed') return `Vegetation cover ${result.vegetation_cover_pct ?? '—'}%`;
  if (item.module_type === 'pest') {
    if (result.pest_detected === false) return 'No insect found';
    return result.pest_group || 'Pest scan';
  }
  return result.common_name
    || (result.detected_disease || '').replace(/___/g, ' - ').replace(/_/g, ' ')
    || 'Leaf scan';
}

function Panel({ title, subtitle, icon: Icon, action, children, className = '' }) {
  return (
    <section className={`surface p-5 sm:p-6 ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-3 min-w-0">
          {Icon && (
            <div className="w-9 h-9 rounded-xl bg-forest-50 dark:bg-forest-950/60 text-forest-700 dark:text-forest-300 flex items-center justify-center shrink-0">
              <Icon className="w-[18px] h-[18px]" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const linkAction = 'text-xs font-semibold text-forest-700 dark:text-forest-300 hover:text-forest-900 dark:hover:text-forest-200 inline-flex items-center gap-0.5 shrink-0';

export default function Dashboard() {
  const { user } = useAuth();
  const { selectedFarmId, farmContext, selectedFarm, farms } = useFarm();
  const navigate = useNavigate();

  // 1. Copilot guidance from the decision engine
  const { data: copilotData, isLoading: isLoadingCopilot } = useQuery({
    queryKey: ['copilot', selectedFarmId],
    queryFn: () => aiService.getCopilot(selectedFarmId),
    enabled: !!selectedFarmId,
    staleTime: 60000,
  });

  // 2. Live weather for the farm
  const { data: weatherData, isLoading: isLoadingWeather } = useQuery({
    queryKey: ['weather', selectedFarmId],
    queryFn: () => aiService.getWeather(selectedFarmId),
    enabled: !!selectedFarmId,
    staleTime: 300000,
  });

  // 3. Tasks
  const { data: tasksData } = useQuery({
    queryKey: ['tasks', selectedFarmId],
    queryFn: () => farmService.getTasks(selectedFarmId),
    enabled: !!selectedFarmId,
  });

  // 4. Reports / recent scans
  const { data: reportsData } = useQuery({
    queryKey: ['reports', selectedFarmId],
    queryFn: () => farmService.getReports(selectedFarmId),
    enabled: !!selectedFarmId,
  });

  // 5. Market benchmark for the active crop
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
  const reports = (reportsData?.predictionHistory || []).filter((r) => ['disease', 'pest', 'weed'].includes(r.module_type));
  const activeCrop = farmContext?.activeCrop;
  const soil = farmContext?.soil;
  const forecast = marketData?.forecast;
  const latestPrice = forecast?.latest_observation;
  const completeness = farmContext?.contextCompleteness?.scorePct;
  const todayRain = weather?.dailyForecast?.[0];
  const pendingTasks = tasks.filter((t) => t.status !== 'completed');
  const firstName = (user?.full_name || '').split(' ')[0];

  const quickActions = [
    { to: '/crop-health/scan', label: 'Scan a crop', hint: 'Disease, pest & cover', icon: Camera },
    { to: '/crop-intelligence/crop-recommendation', label: 'Crop advice', hint: 'Best crops for your soil', icon: Sprout },
    { to: '/crop-intelligence/fertilizer', label: 'Fertilizer plan', hint: 'From your soil test', icon: FlaskConical },
    { to: '/market/prices', label: 'Mandi prices', hint: 'Recent rates & trend', icon: Store },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section
        className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-lift animate-fade-up"
        style={{
          background:
            'radial-gradient(90% 120% at 100% 0%, rgba(142,193,163,0.35) 0%, transparent 55%), radial-gradient(60% 80% at 0% 100%, rgba(114,142,95,0.35) 0%, transparent 60%), linear-gradient(135deg, #1d4532 0%, #183a2b 45%, #0c2118 100%)',
        }}
      >
        <svg
          className="absolute -right-10 -bottom-16 w-72 h-72 text-forest-300/15 pointer-events-none"
          viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
        >
          <path d="M40 170C40 90 90 40 170 30c-10 80-60 130-130 140Z" />
          <path d="M40 170 150 50M70 137l-4-38M95 110l-2-40M120 82l-1-30M70 137l38 2M95 110l40 0M120 82l32-2" />
        </svg>

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="min-w-0">
            <p className="text-sm font-medium text-forest-200/90">
              {greeting()}{firstName ? `, ${firstName}` : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-[32px] leading-tight font-extrabold tracking-tight mt-1 truncate">
              {selectedFarm?.name || (farms?.length ? 'Select a farm' : 'Welcome to AgriVision')}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-forest-100/80">
              {selectedFarm?.location_name && (
                <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{selectedFarm.location_name}</span>
              )}
              <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                <Navigation className="w-3.5 h-3.5" />
                {selectedFarm?.latitude != null
                  ? `${Number(selectedFarm.latitude).toFixed(4)}°, ${Number(selectedFarm.longitude).toFixed(4)}°`
                  : 'No coordinates set'}
              </span>
            </div>
            <p className="text-sm text-forest-100/70 mt-3 max-w-xl">
              {farms?.length
                ? "Today's weather, tasks and recommendations for your farm."
                : 'Add your first farm to get weather, crop and fertilizer guidance for its location.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <Link
              to="/farms"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 ring-1 ring-white/20 text-sm font-semibold backdrop-blur transition"
            >
              {farms?.length ? 'Manage farms' : 'Add a farm'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/crop-health/scan"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-white text-forest-900 dark:text-forest-900 hover:bg-forest-50 text-sm font-bold shadow-lg shadow-black/10 transition active:scale-[0.98]"
            >
              <Camera className="w-4 h-4" />
              Scan a crop
            </Link>
          </div>
        </div>

        {/* Farm context chips */}
        <div className="relative mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-forest-200/70">Active crop</div>
            {activeCrop ? (
              <div className="text-sm font-semibold mt-0.5 truncate">
                {activeCrop.cropName}
                {activeCrop.growthStage ? <span className="text-forest-100/70 font-normal"> · {activeCrop.growthStage}</span> : null}
                {activeCrop.areaAcres != null ? <span className="text-forest-100/70 font-normal"> · {activeCrop.areaAcres} ac</span> : null}
              </div>
            ) : (
              <Link to="/farms" className="text-sm font-semibold mt-0.5 text-amber-200 hover:underline inline-flex items-center gap-1">
                No crop assigned <Plus className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
          <div className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-forest-200/70">Soil test</div>
            {soil ? (
              <div className="text-sm font-semibold mt-0.5">pH {soil.pH ?? '—'} <span className="text-forest-100/70 font-normal">· N {soil.nitrogen ?? '—'} kg/ha</span></div>
            ) : (
              <Link to="/farms" className="text-sm font-semibold mt-0.5 text-forest-100/80 hover:underline">Add a soil test</Link>
            )}
          </div>
          <div className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-forest-200/70">Irrigation</div>
            <div className="text-sm font-semibold mt-0.5 capitalize">{selectedFarm?.irrigation_type || '—'}</div>
          </div>
        </div>
      </section>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Farm profile"
          value={completeness != null ? completeness : '—'}
          unit={completeness != null ? '% complete' : ''}
          subtitle="Location, soil test and active crop"
          icon={Activity}
          status={completeness == null ? 'neutral' : completeness >= 80 ? 'healthy' : 'warning'}
        />

        {activeCrop ? (
          <MetricCard
            title="Active crop & stage"
            value={activeCrop.cropName}
            unit={activeCrop.growthStage ? `(${activeCrop.growthStage})` : ''}
            subtitle={activeCrop.sowingDate
              ? `Sown ${String(activeCrop.sowingDate).slice(0, 10)}${activeCrop.daysSinceSowing != null ? ` · ${activeCrop.daysSinceSowing} days` : ''}`
              : 'Sowing date not recorded'}
            icon={Sprout}
            status="healthy"
          />
        ) : (
          <MetricCard
            title="Active crop & stage"
            isAwaiting
            awaitingText="No crop registered"
            actionText="Register crop"
            onAction={() => navigate('/farms')}
            icon={Sprout}
          />
        )}

        <MetricCard
          title="Rain today"
          value={todayRain ? `${todayRain.rainProbPct ?? '—'}%` : '—'}
          unit={todayRain ? 'chance' : ''}
          subtitle={todayRain
            ? `${todayRain.rainfallMm ?? 0} mm forecast${todayRain.et0Mm != null ? ` · ET₀ ${todayRain.et0Mm} mm` : ''}`
            : 'Weather unavailable'}
          icon={Droplets}
          status="info"
        />

        {latestPrice ? (
          <MetricCard
            title={`Mandi price · ${activeCropName}`}
            value={`₹${Number(forecast.available ? forecast.current_price_inr_per_quintal : latestPrice.modal_price).toLocaleString('en-IN')}`}
            unit="/qtl"
            subtitle={forecast.available
              ? `Typical price (median of ${forecast.observed_history?.[forecast.observed_history.length - 1]?.mandis ?? 'all'} mandis), ${forecast.last_observation_date}`
                + (forecast.likely_range_inr_per_quintal ? ` · next 14 days likely ₹${Math.round(forecast.likely_range_inr_per_quintal[0])}–${Math.round(forecast.likely_range_inr_per_quintal[1])}` : '')
              : `${latestPrice.mandi}, ${latestPrice.date}`}
            icon={Store}
            status="neutral"
          />
        ) : (
          <MetricCard
            title={activeCropName ? `Mandi price · ${activeCropName}` : 'Mandi price'}
            isAwaiting
            awaitingText={activeCropName ? (forecast?.error || 'No recent price records') : 'Add a crop to track prices'}
            icon={Store}
          />
        )}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {quickActions.map(({ to, label, hint, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group surface !shadow-xs p-4 flex items-center gap-3 hover:!shadow-lift hover:-translate-y-0.5 hover:border-forest-200 dark:hover:border-forest-900 transition-all duration-200"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-forest-50 to-sage-100 dark:from-forest-900/60 dark:to-forest-950 text-forest-700 dark:text-forest-300 flex items-center justify-center shrink-0 group-hover:from-forest-600 group-hover:to-forest-800 group-hover:text-white transition-colors">
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{hint}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Copilot recommendations */}
          <Panel
            title="Today's recommendations"
            subtitle="Rule-based guidance from your soil test, forecast, crop stage and tasks. Each item shows why."
            icon={Sparkles}
            action={<Link to="/calendar" className={linkAction}>Calendar <ChevronRight className="w-3.5 h-3.5" /></Link>}
          >
            {isLoadingCopilot ? (
              <LoadingSpinner message="Checking your farm's weather, crop and tasks..." />
            ) : copilot?.recommendations && copilot.recommendations.length > 0 ? (
              <div className="space-y-3">
                {copilot.recommendations.map((rec) => {
                  const isUrgent = rec.priority === 'urgent';
                  return (
                    <div
                      key={rec.id}
                      className={`relative p-4 pl-5 rounded-xl border transition-colors overflow-hidden ${
                        isUrgent
                          ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-900/60'
                          : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 hover:border-forest-200 dark:hover:border-forest-900'
                      }`}
                    >
                      <span className={`absolute left-0 inset-y-0 w-1 ${isUrgent ? 'bg-rose-500' : 'bg-forest-400'}`} />
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <StatusBadge
                              status={isUrgent ? 'attention' : 'info'}
                              label={isUrgent ? 'Urgent' : (rec.priority || 'scheduled').replace(/^\w/, (c) => c.toUpperCase())}
                              size="sm"
                            />
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{rec.title}</h3>
                          </div>
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{rec.action}</p>
                          {rec.rationale && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-semibold">Why: </span>{rec.rationale}
                            </p>
                          )}
                        </div>
                        {rec.actionLink && (
                          <Link to={rec.actionLink} className="btn-secondary !py-1.5 !px-3 !text-xs shrink-0 self-start">
                            Open <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center">
                <div className="w-12 h-12 rounded-2xl bg-forest-50 dark:bg-forest-950/60 text-forest-600 dark:text-forest-300 flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {selectedFarmId ? 'Nothing urgent today' : 'No farm selected'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {selectedFarmId ? 'No weather, crop or task items need attention right now.' : 'Add a farm to see daily recommendations.'}
                </p>
              </div>
            )}
          </Panel>

          {/* Recent scans */}
          <Panel
            title="Recent crop health scans"
            subtitle="Your latest disease, pest and vegetation checks"
            icon={Camera}
            action={<Link to="/crop-health/scan" className={linkAction}><Plus className="w-3.5 h-3.5" /> New scan</Link>}
          >
            {reports.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 -my-1">
                {reports.slice(0, 4).map((item, idx) => {
                  const meta = SCAN_META[item.module_type] || SCAN_META.disease;
                  const Icon = meta.icon;
                  return (
                    <li key={item.id || idx} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.tint}`}>
                          <Icon className="w-[18px] h-[18px]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white capitalize truncate">{scanTitle(item)}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {meta.label}
                            {item.created_at ? ` · ${new Date(item.created_at).toLocaleDateString()}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.confidence_score != null && (
                          <ConfidenceIndicator score={Number(item.confidence_score)} compact />
                        )}
                        <Link to="/reports" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800" title="View in reports">
                          <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700">
                <Camera className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-2">No scans yet</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                  Photograph a single leaf or insect to check it for disease or pests.
                </p>
                <Link to="/crop-health/scan" className="btn-primary !text-xs !py-2 mt-4">
                  Start a scan <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </Panel>

          <WeatherCard weather={weather} isLoading={isLoadingWeather} />
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <Panel
            title="Field tasks"
            icon={Calendar}
            action={
              <span className="text-[11px] font-bold text-forest-800 dark:text-forest-200 bg-forest-100 dark:bg-forest-900/60 px-2 py-0.5 rounded-full">
                {pendingTasks.length} pending
              </span>
            }
          >
            {pendingTasks.length > 0 ? (
              <div className="space-y-2">
                {pendingTasks.slice(0, 4).map((task) => (
                  <div key={task.id} className="flex gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-forest-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{task.title}</span>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">{task.due_date}</span>
                      </div>
                      {task.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{task.description}</p>
                      )}
                    </div>
                  </div>
                ))}
                <Link to="/calendar" className={`${linkAction} w-full justify-center pt-2`}>
                  View full schedule <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">No pending tasks this week.</p>
            )}
          </Panel>

          <Panel
            title="Soil test"
            icon={Sprout}
            action={<Link to="/farms" className={linkAction}>Edit</Link>}
          >
            {soil ? (
              <div>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[
                    ['Nitrogen (N)', soil.nitrogen, 'kg/ha'],
                    ['Phosphorus (P)', soil.phosphorus, 'kg/ha'],
                    ['Potassium (K)', soil.potassium, 'kg/ha'],
                    ['pH', soil.pH, ''],
                    ['Organic carbon', soil.organic_carbon ?? soil.organicCarbon, '%'],
                  ].map(([label, v, unit]) => (
                    <div key={label} className="flex justify-between items-center py-2 text-sm">
                      <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
                      <dd className={`font-mono font-semibold ${v != null ? 'text-slate-900 dark:text-white' : 'text-slate-400 text-xs'}`}>
                        {v != null ? `${v} ${unit}` : 'not recorded'}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="pt-3 mt-1 text-xs text-slate-400 border-t border-slate-100 dark:border-slate-800">
                  Tested {String(soil.sampleDate || '').slice(0, 10) || 'on an unknown date'}
                </p>
              </div>
            ) : (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">No soil test recorded for this farm.</p>
                <Link to="/farms" className="btn-secondary !text-xs !py-2">Add soil test</Link>
              </div>
            )}
          </Panel>

          {/* Assistant call-to-action */}
          <Link
            to="/assistant"
            className="group block relative overflow-hidden rounded-2xl p-5 text-white shadow-card hover:shadow-lift transition-shadow"
            style={{ background: 'linear-gradient(135deg, #22563d 0%, #183a2b 100%)' }}
          >
            <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-forest-400/20 blur-2xl" />
            <div className="relative flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 ring-1 ring-white/20 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold">Ask the AI Farmer Assistant</div>
                <p className="text-xs text-forest-100/75 mt-0.5">Type or speak a question about your crop, weather, pests or prices.</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-forest-200 group-hover:text-white">
                  Start a conversation <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
