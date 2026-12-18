import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Clock, Calendar, RefreshCw, Sprout } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { aiService } from '../services/api';
import MetricCard from '../components/MetricCard';
import DataSourcePanel from '../components/DataSourcePanel';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import ResultNotes from '../components/ResultNotes';

// Crops with crop-specific GDD targets in the phenology table; others use generic targets.
const CROPS = ['banana', 'blackgram', 'chickpea', 'cotton', 'grapes', 'groundnut', 'maize', 'mungbean', 'mustard', 'onion',
  'pigeonpeas', 'pomegranate', 'potato', 'rice', 'soybean', 'sugarcane', 'tomato', 'wheat'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export default function HarvestPrediction() {
  const { selectedFarmId, farmContext, selectedFarm, farms, isLoadingFarms } = useFarm();
  const activeCrop = farmContext?.activeCrop;

  const [formData, setFormData] = useState({ crop_name: '', sowing_date: '' });
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setFormData({
      crop_name: activeCrop?.cropName ? activeCrop.cropName.toLowerCase() : '',
      sowing_date: activeCrop?.sowingDate ? String(activeCrop.sowingDate).split('T')[0] : '',
    });
    setResult(null);
  }, [activeCrop]);

  const mutation = useMutation({
    mutationFn: (data) => aiService.predictHarvest(data),
    onSuccess: (res) => { setResult(res); setErrorMsg(''); },
    onError: (err) => { setResult(null); setErrorMsg(err.message); },
  });

  const handlePredict = (e) => {
    e.preventDefault();
    mutation.mutate({
      farm_id: selectedFarmId || undefined,
      crop_cycle_id: activeCrop?.id || undefined,
      crop_name: formData.crop_name,
      sowing_date: formData.sowing_date,
    });
  };

  if (isLoadingFarms) {
    return <div className="p-12 text-center text-slate-500 font-medium text-xs">Loading farm profile...</div>;
  }

  if (!selectedFarmId && farms?.length === 0) {
    return (
      <EmptyState
        title="Register a farm first"
        description="Harvest timing is computed from daily temperatures at your farm's location since the sowing date."
        actionText="My Farms"
        actionLink="/farms"
      />
    );
  }

  const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold';
  const label = 'block text-xs font-bold text-slate-700 uppercase mb-1';
  const today = new Date().toISOString().slice(0, 10);
  const ev = result?.evidence;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Growing Degree Days
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">Harvest Window Estimate</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Accumulates heat units from the sowing date using observed daily temperatures at {selectedFarm?.name || 'your farm'},
          then projects the remaining days with the 7-day forecast.
        </p>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6">
        <form onSubmit={handlePredict} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Crop</label>
              <select required value={formData.crop_name} onChange={(e) => setFormData({ ...formData, crop_name: e.target.value })} className={input}>
                <option value="" disabled>Select crop</option>
                {CROPS.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
                {formData.crop_name && !CROPS.includes(formData.crop_name) && (
                  <option value={formData.crop_name}>{cap(formData.crop_name)} (generic targets)</option>
                )}
              </select>
            </div>
            <div>
              <label className={label}>Sowing / transplanting date</label>
              <input type="date" required max={today} value={formData.sowing_date}
                onChange={(e) => setFormData({ ...formData, sowing_date: e.target.value })} className={input} />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button type="submit" disabled={mutation.isPending}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50">
              {mutation.isPending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-4 h-4" />}
              <span>{mutation.isPending ? 'Calculating...' : 'Estimate harvest window'}</span>
            </button>
          </div>
        </form>
      </div>

      {result?.estimated_harvest_date && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              title="Harvest window"
              value={fmtDate(result.maturity_window?.start_date)}
              unit="to"
              subtitle={fmtDate(result.maturity_window?.end_date)}
              icon={Calendar}
              status="neutral"
            />
            <MetricCard
              title="Days remaining"
              value={result.remaining_days}
              unit="days"
              subtitle={`Estimated date ${fmtDate(result.estimated_harvest_date)} (±${result.prediction_uncertainty_days} days)`}
              icon={Clock}
              status="neutral"
            />
            <MetricCard
              title="Heat units"
              value={Math.round(result.accumulated_gdd)}
              unit={`/ ${Math.round(result.target_gdd)} GDD`}
              subtitle={`${result.maturity_percentage}% of thermal time • ${result.current_stage || ''}`}
              icon={Sprout}
              status="neutral"
            />
          </div>

          {Array.isArray(result.field_recommendations) && result.field_recommendations.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">Field notes</h2>
              <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                {result.field_recommendations.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}

          <ResultNotes
            warnings={result.phenology_source && result.phenology_source.startsWith('generic') ? [`Using ${result.phenology_source}.`] : []}
            sources={ev?.inputSources}
          />

          <DataSourcePanel
            title="Method"
            modelName={result.methodology}
            algorithm={result.gdd_method}
            datasetSource={result.phenology_source}
            inputsUsed={{
              Crop: result.crop,
              'Sowing date': result.sowing_date,
              'Days in field': result.days_in_field,
              'Base temperature': `${result.base_temp_c} °C`,
              'Daily GDD rate': result.daily_gdd_rate,
            }}
          />
        </div>
      )}
    </div>
  );
}
