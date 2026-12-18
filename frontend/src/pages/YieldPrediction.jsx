import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { TrendingUp, BarChart3, RefreshCw, Sprout } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { aiService } from '../services/api';
import MetricCard from '../components/MetricCard';
import DataSourcePanel from '../components/DataSourcePanel';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import ResultNotes from '../components/ResultNotes';

// Crops, soil and irrigation types present in the yield model's training data.
const CROPS = ['apple', 'banana', 'blackgram', 'chickpea', 'cotton', 'grapes', 'kidneybeans', 'lentil', 'maize', 'mango',
  'mothbeans', 'mungbean', 'onion', 'pigeonpeas', 'pomegranate', 'potato', 'rice', 'soybean', 'sugarcane', 'tomato',
  'watermelon', 'wheat'];
const SOILS = ['Alluvial', 'Black', 'Clay', 'Red', 'Sandy loam'];
const IRRIGATION = ['Canal / Flood', 'Drip', 'Rainfed', 'Sprinkler', 'Tube Well'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const EMPTY = { crop_name: '', area_acres: '', rainfall_mm: '', temp_c: '', n_applied: '', p_applied: '', k_applied: '', soil_type: '', irrigation_type: '' };

export default function YieldPrediction() {
  const { selectedFarmId, farmContext, farms, isLoadingFarms } = useFarm();
  const activeCrop = farmContext?.activeCrop;

  const [formData, setFormData] = useState(EMPTY);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Pre-fill only what the farm record actually holds; everything else stays blank.
  useEffect(() => {
    setFormData({
      ...EMPTY,
      crop_name: activeCrop?.cropName ? activeCrop.cropName.toLowerCase() : '',
      area_acres: activeCrop?.areaAcres ?? '',
      soil_type: farmContext?.soilType || '',
      irrigation_type: farmContext?.irrigationType || '',
    });
    setResult(null);
  }, [farmContext, activeCrop]);

  const mutation = useMutation({
    mutationFn: (data) => aiService.predictYield(data),
    onSuccess: (res) => { setResult(res); setErrorMsg(''); },
    onError: (err) => { setResult(null); setErrorMsg(err.message); },
  });

  const handlePredict = (e) => {
    e.preventDefault();
    const payload = { farm_id: selectedFarmId || undefined, crop_cycle_id: activeCrop?.id || undefined };
    for (const [k, v] of Object.entries(formData)) {
      if (v === '' || v === null || v === undefined) continue;
      payload[k] = ['crop_name', 'soil_type', 'irrigation_type'].includes(k) ? v : Number(v);
    }
    mutation.mutate(payload);
  };

  if (isLoadingFarms) {
    return <div className="p-12 text-center text-slate-500 font-medium text-xs">Loading farm profile...</div>;
  }

  if (!selectedFarmId && farms?.length === 0) {
    return (
      <EmptyState
        title="Register a farm first"
        description="Yield estimates use your farm's location (for rainfall and temperature since sowing) and your recorded fertilizer applications."
        actionText="My Farms"
        actionLink="/farms"
      />
    );
  }

  const set = (k) => (e) => setFormData({ ...formData, [k]: e.target.value });
  const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold';
  const label = 'block text-xs font-bold text-slate-700 uppercase mb-1';
  const ev = result?.evidence;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Production Intelligence
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">Crop Yield Estimate</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Leave rainfall, temperature and applied N/P/K blank to use observed weather since sowing and your recorded fertilizer
          applications. The model only accepts values inside the range it was trained on.
        </p>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <form onSubmit={handlePredict} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={label}>Crop</label>
              <select required value={formData.crop_name} onChange={set('crop_name')} className={input}>
                <option value="" disabled>Select crop</option>
                {CROPS.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>Field area (acres)</label>
              <input type="number" step="0.1" min="0.1" required value={formData.area_acres} onChange={set('area_acres')} className={input} />
            </div>
            <div>
              <label className={label}>Season rainfall (mm)</label>
              <input type="number" min="0" placeholder="Auto from weather history" value={formData.rainfall_mm} onChange={set('rainfall_mm')} className={input} />
            </div>
            <div>
              <label className={label}>Mean temperature (°C)</label>
              <input type="number" step="0.1" placeholder="Auto from weather history" value={formData.temp_c} onChange={set('temp_c')} className={input} />
            </div>
            <div>
              <label className={label}>Soil type</label>
              <select required value={formData.soil_type} onChange={set('soil_type')} className={input}>
                <option value="" disabled>Select soil type</option>
                {SOILS.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>Irrigation</label>
              <select required value={formData.irrigation_type} onChange={set('irrigation_type')} className={input}>
                <option value="" disabled>Select irrigation</option>
                {IRRIGATION.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[['n_applied', 'N applied (kg/acre)'], ['p_applied', 'P₂O₅ applied (kg/acre)'], ['k_applied', 'K₂O applied (kg/acre)']].map(([k, l]) => (
              <div key={k}>
                <label className={label}>{l}</label>
                <input type="number" min="0" placeholder="Auto from fertilizer records" value={formData[k]} onChange={set(k)} className={input} />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Applied nutrients are what you put on the field this season, not soil-test values. Record applications under My Farms.
          </p>

          <div className="pt-2 flex justify-end">
            <button type="submit" disabled={mutation.isPending}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50">
              {mutation.isPending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
              <span>{mutation.isPending ? 'Estimating...' : 'Estimate yield'}</span>
            </button>
          </div>
        </form>
      </div>

      {result?.predicted_yield_kg_per_acre != null && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              title="Projected total"
              value={result.total_projected_production_quintals}
              unit="quintals"
              subtitle={`Across ${result.area_acres} acres`}
              icon={TrendingUp}
              status="neutral"
            />
            <MetricCard
              title="Yield per acre"
              value={(result.predicted_yield_kg_per_acre / 100).toFixed(1)}
              unit="q / acre"
              subtitle={`${Math.round(result.predicted_yield_kg_per_acre)} kg/acre`}
              icon={Sprout}
              status="neutral"
            />
            <MetricCard
              title="Likely range"
              value={result.lower_bound != null && result.upper_bound != null
                ? `${(result.lower_bound / 100).toFixed(1)} – ${(result.upper_bound / 100).toFixed(1)}`
                : 'Not available'}
              unit={result.lower_bound != null ? 'q / acre' : ''}
              subtitle={result.interval_method || 'No interval for this crop'}
              icon={BarChart3}
              status="neutral"
            />
          </div>

          <ResultNotes warnings={result.warnings} sources={ev?.inputSources} />

          <DataSourcePanel
            title="Model and data"
            modelName={result.algorithm || 'Yield regression model'}
            version={result.modelVersion}
            datasetSource={result.training_data_note}
            metrics={{
              ...(result.r2_score != null ? { 'holdout R²': result.r2_score } : {}),
              ...(result.mae != null ? { 'MAE kg/acre': result.mae } : {}),
              ...(result.rmse != null ? { 'RMSE kg/acre': result.rmse } : {}),
            }}
            inputsUsed={ev?.inputsUsed}
          />
        </div>
      )}
    </div>
  );
}
