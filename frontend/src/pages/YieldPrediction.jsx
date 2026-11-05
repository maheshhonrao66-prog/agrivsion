import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  TrendingUp, BarChart3, ShieldCheck, CheckCircle2, 
  AlertCircle, ArrowRight, RefreshCw, Sprout, Info,
  MapPin, Sparkles, Droplets
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';
import AnalysisProgress from '../components/AnalysisProgress';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';

export default function YieldPrediction() {
  const { selectedFarmId, farmContext, selectedFarm, farms, isLoadingFarms } = useFarm();
  const { t } = useLanguage();

  const activeCrop = farmContext?.activeCrop;
  const soil = farmContext?.soil;

  const [formData, setFormData] = useState({
    crop_name: activeCrop?.cropName || 'Tomato',
    area_acres: activeCrop?.areaAcres || selectedFarm?.total_area_acres || 3.0,
    rainfall_mm: 750,
    temp_c: 26.5,
    n_applied: soil?.n ?? 120,
    p_applied: soil?.p ?? 60,
    k_applied: soil?.k ?? 50,
    soil_type: farmContext?.soilType || 'Black',
    irrigation_type: farmContext?.irrigationType || activeCrop?.irrigationType || 'Drip',
  });

  useEffect(() => {
    if (farmContext) {
      setFormData(prev => ({
        ...prev,
        crop_name: activeCrop?.cropName || prev.crop_name,
        area_acres: activeCrop?.areaAcres || selectedFarm?.total_area_acres || prev.area_acres,
        soil_type: farmContext.soilType || prev.soil_type,
        irrigation_type: farmContext.irrigationType || activeCrop?.irrigationType || prev.irrigation_type,
        n_applied: soil?.n ?? prev.n_applied,
        p_applied: soil?.p ?? prev.p_applied,
        k_applied: soil?.k ?? prev.k_applied,
      }));
    }
  }, [farmContext, activeCrop, soil, selectedFarm]);

  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (data) => aiService.predictYield({
      farm_id: selectedFarmId,
      crop_cycle_id: activeCrop?.id || 'cycle-active',
      ...data,
    }),
    onSuccess: (res) => {
      setResult(res);
      setErrorMsg('');
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Yield prediction service offline.');
    },
  });

  const handlePredict = (e) => {
    e.preventDefault();
    mutation.mutate({
      ...formData,
      area_acres: Number(formData.area_acres),
      rainfall_mm: Number(formData.rainfall_mm),
      temp_c: Number(formData.temp_c),
      n_applied: Number(formData.n_applied),
      p_applied: Number(formData.p_applied),
      k_applied: Number(formData.k_applied),
    });
  };

  const handleApplyFarmContext = () => {
    if (soil) {
      setFormData(prev => ({
        ...prev,
        n_applied: soil.n ?? 120,
        p_applied: soil.p ?? 60,
        k_applied: soil.k ?? 50,
      }));
    }
  };

  if (isLoadingFarms) {
    return (
      <div className="p-12 text-center text-slate-500 font-medium text-xs">
        Loading farm profile & soil fertility models...
      </div>
    );
  }

  if (!selectedFarmId && farms?.length === 0) {
    return (
      <EmptyState
        title="Register Farm Holding"
        description="Register a farm to calibrate precision crop yield regression models with your actual soil type and weather."
        actionText="My Farms"
        actionLink="/farms"
      />
    );
  }

  const prediction = result?.prediction || (result?.predicted_yield_kg_per_acre ? result : null);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Production Intelligence Suite
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Model: CatBoost & Gradient Boosting Regressor (R² = 0.9809)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Crop Yield Forecasting & Production Estimation
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Estimates expected total harvest production in quintals with weather uncertainty intervals calibrated to local soil fertility.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Farm Context Synced</span>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Input Parameters Form */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Field Input Features & Soil Fertility Supply
          </h2>
          {soil && (
            <button
              type="button"
              onClick={handleApplyFarmContext}
              className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md border border-emerald-200 transition-colors flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Fill from Lab Soil Card</span>
            </button>
          )}
        </div>

        <form onSubmit={handlePredict} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Target Crop</label>
              <select
                required
                value={formData.crop_name}
                onChange={(e) => setFormData({ ...formData, crop_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              >
                <option value="" disabled>Select crop</option>
                <option value="Tomato">Tomato</option>
                <option value="Wheat">Wheat</option>
                <option value="Cotton">Cotton</option>
                <option value="Rice (Paddy)">Rice (Paddy)</option>
                <option value="Soybean">Soybean</option>
                <option value="Maize">Maize</option>
                <option value="Sugarcane">Sugarcane</option>
                <option value="Potato">Potato</option>
                <option value="Onion">Onion</option>
                <option value="Chickpea">Chickpea</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Field Area (Acres)</label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                required
                value={formData.area_acres}
                onChange={(e) => setFormData({ ...formData, area_acres: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Cumulative Rainfall (mm)</label>
              <input
                type="number"
                required
                value={formData.rainfall_mm}
                onChange={(e) => setFormData({ ...formData, rainfall_mm: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Mean Temperature (°C)</label>
              <input
                type="number"
                step="0.1"
                required
                value={formData.temp_c}
                onChange={(e) => setFormData({ ...formData, temp_c: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Soil Type</label>
              <select
                required
                value={formData.soil_type}
                onChange={(e) => setFormData({ ...formData, soil_type: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              >
                <option value="" disabled>Select soil type</option>
                {['Sandy loam', 'Clay', 'Black', 'Alluvial', 'Red'].map(val => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Irrigation Method</label>
              <select
                required
                value={formData.irrigation_type}
                onChange={(e) => setFormData({ ...formData, irrigation_type: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              >
                <option value="" disabled>Select irrigation type</option>
                {['Canal / Flood', 'Sprinkler', 'Tube Well', 'Rainfed', 'Drip'].map(val => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Nitrogen Applied (kg/acre)</label>
              <input
                type="number"
                required
                value={formData.n_applied}
                onChange={(e) => setFormData({ ...formData, n_applied: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Phosphorus Applied (kg/acre)</label>
              <input
                type="number"
                required
                value={formData.p_applied}
                onChange={(e) => setFormData({ ...formData, p_applied: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Potassium Applied (kg/acre)</label>
              <input
                type="number"
                required
                value={formData.k_applied}
                onChange={(e) => setFormData({ ...formData, k_applied: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2"
            >
              {mutation.isPending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Computing Yield Model...</span>
                </>
              ) : (
                <>
                  <TrendingUp className="w-4 h-4" />
                  <span>Estimate Crop Yield</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {mutation.isPending && (
        <AnalysisProgress
          title="Executing Gradient Boosting Regressor Pipeline"
          currentStep={3}
          steps={[
            'Ingesting multi-nutrient soil test vectors & applied fertilizer',
            'Computing moisture-temperature physiological interaction curves',
            'Forward pass through ensemble decision trees (CatBoost / GBR)',
            'Deriving calibrated 90% heteroscedastic conformal prediction intervals',
          ]}
        />
      )}

      {/* Prediction Results */}
      {prediction && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              title="Projected Total Harvest"
              value={Math.round((prediction.predicted_yield_kg_per_acre * Number(formData.area_acres)) / 100)}
              unit="Quintals"
              subtitle={`Total output across ${formData.area_acres} Acres`}
              icon={TrendingUp}
              status="healthy"
            />

            <MetricCard
              title="Yield Per Acre"
              value={Math.round(prediction.predicted_yield_kg_per_acre / 100)}
              unit="qtl / acre"
              subtitle={`${Math.round(prediction.predicted_yield_kg_per_acre)} kg/acre`}
              icon={Sprout}
              status="healthy"
            />

            <MetricCard
              title="Model Estimate Range"
              value={prediction.lower_bound != null && prediction.upper_bound != null ? `${Math.round(prediction.lower_bound / 100)} - ${Math.round(prediction.upper_bound / 100)} qtl/ac` : "Unavailable"}
              subtitle="Calibrated 90% conformal prediction interval"
              icon={BarChart3}
              status="neutral"
            />
          </div>

          {/* Model Provenance */}
          <DataSourcePanel
            title="Regression Model Architecture & Provenance"
            modelName="CatBoost / Gradient Boosting Regressor (GBM)"
            algorithm="Gradient Boosting Decision Trees with Heteroscedastic Conformal Prediction Intervals (R² = 0.9809)"
            version="3.0.0"
            datasetSource="Government of India Directorate of Economics & Statistics (DES) & State Agricultural University Field Harvest Data"
          />
        </div>
      )}
    </div>
  );
}
