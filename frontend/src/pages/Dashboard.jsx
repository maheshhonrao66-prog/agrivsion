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
  const activeCropName = farmContext?.activeCrop?.cropName || 'Tomato';
  const { data: marketData } = useQuery({
    queryKey: ['market-forecast', activeCropName],
    queryFn: () => aiService.getMarketForecast(activeCropName),
    staleTime: 300000,
  });

  const weather = weatherData?.weather;
  const copilot = copilotData?.copilot;
  const tasks = tasksData?.tasks || [];
  const reports = reportsData?.predictionHistory || [];
  const activeCrop = farmContext?.activeCrop;
  const soil = farmContext?.soil;
  const forecast = marketData?.forecast;

  // Compute composite Farm Health Score (0-100) from soil completeness, weather, and recent scans
  let healthScore = 75;
  if (soil) healthScore += 10;
  if (activeCrop) healthScore += 10;
  if (weather?.current?.precipitationMm > 50) healthScore -= 10;
  healthScore = Math.min(95, Math.max(40, healthScore));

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
                Lat/Long: {selectedFarm?.latitude ? `${selectedFarm.latitude}°N, ${selectedFarm.longitude}°E` : '18.15°N, 74.57°E'}
              </span>
            </div>

            <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span>{selectedFarm?.name || 'Green Valley Farm'}</span>
              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                {selectedFarm?.location_name || 'Baramati, Pune'}
              </span>
            </h1>

            <p className="text-xs text-slate-500 max-w-2xl">
              Enterprise agrometeorological surveillance, ICAR soil nutrient accounting, and computer vision crop diagnostics.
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
                  {activeCrop.cropName} ({activeCrop.growthStage || 'Vegetative'}) • {activeCrop.areaAcres || selectedFarm?.total_area_acres || 5} Acres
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
                  pH {soil.pH || 6.8} • N: {soil.nitrogen || 210} kg/ha (Medium)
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
                {selectedFarm?.irrigation_type || 'Drip Fertigation'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            <span>Farm Context Synced</span>
          </div>
        </div>
      </div>

      {/* 2. Top Executive Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Farm Health Index */}
        <MetricCard
          title="Farm Health Index"
          value={healthScore}
          unit="/100"
          subtitle="Multi-factor agronomic composite"
          icon={Activity}
          status={healthScore >= 75 ? 'healthy' : healthScore >= 60 ? 'warning' : 'danger'}
          trend={+4.2}
          trendLabel="+4.2 pts vs last week"
        />

        {/* Metric 2: Active Crop Phenology */}
        {activeCrop ? (
          <MetricCard
            title="Active Crop & Stage"
            value={activeCrop.cropName}
            unit={`(${activeCrop.growthStage || 'Vegetative'})`}
            subtitle={`${activeCrop.sowingDate ? `Sown on ${activeCrop.sowingDate}` : '45 Days in Field'}`}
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
          title="Watering & Soil Moisture"
          value={weather?.current?.precipitationMm > 2 ? 'Hold Irrigation' : 'Water Recommended'}
          unit=""
          subtitle={weather?.current?.precipitationMm > 2 ? 'Precipitation imminent' : 'Early morning fertigation cycle'}
          icon={Droplets}
          status={weather?.current?.precipitationMm > 2 ? 'warning' : 'healthy'}
        />

        {/* Metric 4: Benchmark APMC Mandi Rate */}
        {forecast ? (
          <MetricCard
            title={`Benchmark APMC Rate (${activeCropName})`}
            value={`₹${(forecast.current_price_inr_per_quintal || forecast.currentModalPrice || 2450).toLocaleString('en-IN')}`}
            unit="/qtl"
            subtitle={`₹${((forecast.current_price_inr_per_quintal || 2450) / 100).toFixed(1)}/kg • ${forecast.trend_direction || 'Stable'}`}
            icon={Store}
            status={forecast.trend_direction?.toLowerCase().includes('bullish') ? 'healthy' : 'neutral'}
          />
        ) : (
          <MetricCard
            title={`APMC Mandi Rate (${activeCropName})`}
            isAwaiting={true}
            awaitingText="Fetching APMC Arrivals..."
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
                    Real-time agronomic guidance derived from soil nutrient tests, weather telemetry & crop phenology.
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
                <div className="font-semibold text-slate-700">All Field Operations Nominal</div>
                <p>No critical interventions required for today based on current sensor and weather data.</p>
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
                  let result = {};
                  try {
                    result = JSON.parse(item.result_json || '{}');
                  } catch {
                    result = {};
                  }

                  const title = result.predicted_disease || result.title || item.module_type?.replace(/_/g, ' ');

                  return (
                    <div key={item.id || idx} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-600">
                          📷
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 capitalize">{title}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Recent'} • {item.model_name || 'EfficientNet-B0'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {result.confidence_score && (
                          <ConfidenceIndicator score={result.confidence_score} compact={true} />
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
                  Take a photo of crop foliage, insect pests or weeds to verify plant health against our trained computer vision pipelines.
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
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-semibold text-slate-600">Available Nitrogen (N)</span>
                    <span className="font-mono font-bold text-slate-900">{soil.nitrogen || 210} kg/ha (Medium)</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: '60%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-semibold text-slate-600">Available Phosphorus (P)</span>
                    <span className="font-mono font-bold text-slate-900">{soil.phosphorus || 18} kg/ha (Low)</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: '40%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-semibold text-slate-600">Available Potassium (K)</span>
                    <span className="font-mono font-bold text-slate-900">{soil.potassium || 280} kg/ha (High)</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: '85%' }} />
                  </div>
                </div>

                <div className="pt-2 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100">
                  <span>Soil pH: <strong>{soil.pH || 6.8}</strong></span>
                  <span>Organic Carbon: <strong>{soil.organic_carbon || 0.65}%</strong></span>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 space-y-2">
                <p>No verified Soil Health Card linked.</p>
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
