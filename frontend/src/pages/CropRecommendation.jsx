import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  Sprout, CheckCircle2, AlertCircle, ArrowRight, 
  HelpCircle, ChevronRight, BarChart3, Droplets, 
  Thermometer, CloudRain, ShieldCheck, RefreshCw,
  MapPin, Compass, Calendar
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';
import AnalysisProgress from '../components/AnalysisProgress';
import ErrorAlert from '../components/ErrorAlert';
import ResultNotes from '../components/ResultNotes';

export default function CropRecommendation() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const soil = farmContext?.soil;

  const blankFromSoil = (sl) => ({
    soil_nitrogen: sl?.n ?? '',
    soil_phosphorus: sl?.p ?? '',
    soil_potassium: sl?.k ?? '',
    soil_ph: sl?.ph ?? '',
    rainfall_mm: '',
    temperature_c: '',
    humidity_pct: '',
  });
  const [formData, setFormData] = useState(() => blankFromSoil(soil));

  useEffect(() => {
    setFormData(blankFromSoil(farmContext?.soil));
    setResult(null);
  }, [farmContext]);

  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (params) => aiService.recommendCrop(params),
    onSuccess: (res) => { setResult(res); setErrorMsg(''); },
    onError: (err) => { setResult(null); setErrorMsg(err.message); },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = { farm_id: selectedFarmId || undefined };
    for (const [k, v] of Object.entries(formData)) if (v !== '' && v !== null && v !== undefined) payload[k] = Number(v);
    mutation.mutate(payload);
  };

  const rawList = result?.recommendations || result?.recommended_crops || [];
  const recommendedCrops = rawList.map((item, idx) => {
    if (typeof item === 'string') return { crop_name: item };
    return {
      crop_name: item.crop_name || item.crop || item.name,
      confidence: item.confidence !== undefined ? item.confidence : (item.probability !== undefined ? item.probability : (item.suitability_score !== undefined ? item.suitability_score / 100 : undefined)),
      reasoning: item.reasoning,
      water_requirement: item.water_requirement,
      soil_reaction: item.soil_reaction,
      growth_duration: item.growth_duration,
      season: item.season,
      konkan_suitability: item.konkan_suitability,
    };
  });
  const topCrop = recommendedCrops[0] || (result?.top_crop ? { crop_name: result.top_crop, confidence: result.topCropConfidence } : null);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Crop Intelligence Suite
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Random forest classifier</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Crop Recommendation
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranks crops whose training examples best match your soil test and climate. Leave temperature and humidity blank to use live weather at {selectedFarm?.name || 'your farm'}. The model was trained on a public crop-recommendation dataset, so treat the ranking as a starting point and check with local advisers.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className={`w-2 h-2 rounded-full ${soil ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{soil ? `Soil test from ${String(soil.sampleDate || '').slice(0, 10)}` : 'No soil test on file'}</span>
          </div>
        </div>

      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Main Analysis Form */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <span>Soil Nutrients & Microclimatic Parameters</span>
          </h2>
          <span className="text-xs text-slate-400">Enter measured values; ranges shown are what the model was trained on</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Nitrogen (N)
              </label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min="0" max="148" title="Model range 0–148"
                  value={formData.soil_nitrogen}
                  onChange={(e) => {
                    setFormData({ ...formData, soil_nitrogen: (e.target.value === '' ? '' : Number(e.target.value)) });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 pr-14"
                />
                <span className="absolute right-2.5 top-2 text-[11px] text-slate-400">kg/ha</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phosphorus (P)
              </label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min="0" max="153" title="Model range 0–153"
                  value={formData.soil_phosphorus}
                  onChange={(e) => {
                    setFormData({ ...formData, soil_phosphorus: (e.target.value === '' ? '' : Number(e.target.value)) });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 pr-14"
                />
                <span className="absolute right-2.5 top-2 text-[11px] text-slate-400">kg/ha</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Potassium (K)
              </label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min="0" max="216" title="Model range 0–216"
                  value={formData.soil_potassium}
                  onChange={(e) => {
                    setFormData({ ...formData, soil_potassium: (e.target.value === '' ? '' : Number(e.target.value)) });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 pr-14"
                />
                <span className="absolute right-2.5 top-2 text-[11px] text-slate-400">kg/ha</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Soil pH Reaction
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={formData.soil_ph}
                onChange={(e) => {
                  setFormData({ ...formData, soil_ph: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Rainfall in growing period (mm)
              </label>
              <input
                type="number"
                required
                min="1" max="315" title="Model range 1–315"
                  value={formData.rainfall_mm}
                onChange={(e) => {
                  setFormData({ ...formData, rainfall_mm: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Mean temperature (°C)
              </label>
              <input
                type="number"
                step="0.5"
                placeholder="Live weather"
                min="6" max="46" title="Model range 6–46"
                  value={formData.temperature_c}
                onChange={(e) => {
                  setFormData({ ...formData, temperature_c: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Relative humidity (%)
              </label>
              <input
                type="number"
                placeholder="Live weather"
                min="8" max="100" title="Model range 8–100"
                  value={formData.humidity_pct}
                onChange={(e) => {
                  setFormData({ ...formData, humidity_pct: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
            <span className="text-[11px] text-slate-400">Rainfall is required: use the expected rainfall over the crop season, not annual rainfall.</span>

            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2"
            >
              {mutation.isPending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Computing Suitability...</span>
                </>
              ) : (
                <>
                  <Sprout className="w-4 h-4" />
                  <span>Calculate Crop Suitability</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Analysis Progress */}
      {mutation.isPending && (
        <AnalysisProgress
          title="Ranking crops"
          currentStep={2}
          steps={[
            'Checking inputs against the training range',
            'Filling temperature and humidity from live weather if blank',
            'Running the random forest and ranking crops',
          ]}
        />
      )}

      {/* Results Dashboard */}
      {result && (
        <div className="space-y-6">
          {/* Top Recommendation Banner */}
          {topCrop && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded">
                  Best match
                </span>
                <span className="text-xs font-mono font-bold text-emerald-800">
                  Rank 1 • {topCrop.confidence != null ? `${Math.round(topCrop.confidence * 100)}% model probability` : ''}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                  {topCrop.crop_name || topCrop.name || topCrop}
                </h3>
                {topCrop.konkan_suitability && (
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-100/80 px-2.5 py-1 rounded-md border border-emerald-200">
                    Konkan note: {topCrop.konkan_suitability}
                  </span>
                )}
              </div>

              {topCrop.reasoning && (
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  {topCrop.reasoning}
                </p>
              )}
            </div>
          )}

          {/* Key Agronomic Decision Factors */}
          {result.decisionFactors && result.decisionFactors.length > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <div className="font-bold text-slate-900 uppercase tracking-wider text-[10px]">
                Notes on your inputs:
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-600">
                {result.decisionFactors.map((factor, idx) => (
                  <li key={idx}>{factor}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Comparison Table Between Suitable Alternatives */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Other candidates
              </h3>
              <span className="text-xs text-slate-400">Model probabilities and general crop facts</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">Rank & Crop</th>
                    <th className="py-2.5 px-3">Suitability Match</th>
                    <th className="py-2.5 px-3">Water Requirement</th>
                    <th className="py-2.5 px-3">Soil pH Range</th>
                    <th className="py-2.5 px-3">Duration & Season</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {recommendedCrops.map((c, idx) => {
                    const name = c.crop_name || c.name || c;
                    const matchPct = Number.isFinite(c.confidence) ? `${Math.round(c.confidence * 100)}%` : null;

                    return (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-3 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[10px] flex items-center justify-center font-bold">
                              {idx + 1}
                            </span>
                            <span>{name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full"
                                style={{ width: matchPct || '0%' }}
                              />
                            </div>
                            <span className="font-mono font-bold text-slate-800">{matchPct || 'N/A'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {c.water_requirement || '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-mono">
                          {c.soil_reaction || '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {c.growth_duration || '—'}{c.season ? ` (${c.season})` : ''}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <StatusBadge
                            status={idx === 0 ? 'healthy' : 'info'}
                            label={idx === 0 ? 'Best match' : 'Alternative'}
                            size="sm"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ResultNotes sources={result.evidence?.inputSources} />

          {/* Model & Provenance Panel */}
          <DataSourcePanel
            title="Model and inputs"
            modelName={result.algorithm || 'Random forest classifier'}
            version={result.modelVersion}
            datasetSource="Public crop-recommendation dataset (22 crops); holdout scores on that dataset do not measure field performance"
            inputsUsed={result.evidence?.inputsUsed}
          />
        </div>
      )}
    </div>
  );
}
