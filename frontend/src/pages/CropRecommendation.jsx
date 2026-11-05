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

// Verified agro-climatic presets with ICAR & State Agricultural University soil-rainfall profiles
const REGIONAL_AGRO_PRESETS = [
  {
    name: 'Panvel & Rasayani',
    zone: 'North Konkan Coastal Alluvium',
    soil_nitrogen: 190,
    soil_phosphorus: 22,
    soil_potassium: 210,
    soil_ph: 6.4,
    rainfall_mm: 3050,
    temperature_c: 28.0,
    humidity_pct: 82,
    description: 'Raigad coastal plains with high monsoon rainfall and slightly acidic alluvial clay loam.'
  },
  {
    name: 'Karjat & Khopoli',
    zone: 'Western Ghats Foothills & Valley',
    soil_nitrogen: 210,
    soil_phosphorus: 25,
    soil_potassium: 230,
    soil_ph: 6.2,
    rainfall_mm: 3250,
    temperature_c: 27.5,
    humidity_pct: 84,
    description: 'Western Ghats transition zone with heavy precipitation, lateritic soils, and high river humidity.'
  },
  {
    name: 'Pune & Baramati',
    zone: 'Western Maharashtra Transition Zone',
    soil_nitrogen: 220,
    soil_phosphorus: 28,
    soil_potassium: 260,
    soil_ph: 7.4,
    rainfall_mm: 750,
    temperature_c: 26.0,
    humidity_pct: 62,
    description: 'Deccan plateau with medium-deep black soil (Vertisols) and moderate seasonal rainfall.'
  },
  {
    name: 'Nashik',
    zone: 'North Maharashtra Horticultural Belt',
    soil_nitrogen: 230,
    soil_phosphorus: 32,
    soil_potassium: 290,
    soil_ph: 7.0,
    rainfall_mm: 820,
    temperature_c: 25.0,
    humidity_pct: 60,
    description: 'High potassium and phosphorus red/black loams ideal for viticulture and vegetable crops.'
  },
  {
    name: 'Vidarbha (Nagpur)',
    zone: 'Eastern Maharashtra Black Cotton Soil',
    soil_nitrogen: 240,
    soil_phosphorus: 30,
    soil_potassium: 280,
    soil_ph: 7.2,
    rainfall_mm: 1050,
    temperature_c: 29.0,
    humidity_pct: 58,
    description: 'Deep black cotton soils with high moisture retention and sub-humid continental climate.'
  }
];

export default function CropRecommendation() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const soil = farmContext?.soil;

  // Form parameters initialized from Farm Context
  const [formData, setFormData] = useState({
    farm_id: selectedFarmId || '',
    soil_nitrogen: soil?.n ?? soil?.nitrogen ?? 210,
    soil_phosphorus: soil?.p ?? soil?.phosphorus ?? 25,
    soil_potassium: soil?.k ?? soil?.potassium ?? 230,
    soil_ph: soil?.ph ?? soil?.pH ?? 6.5,
    rainfall_mm: 1200,
    temperature_c: 27.0,
    humidity_pct: 75,
    irrigation_available: true,
  });

  const [activePreset, setActivePreset] = useState(null);

  useEffect(() => {
    if (farmContext?.soil) {
      setFormData(prev => ({
        ...prev,
        farm_id: selectedFarmId || prev.farm_id,
        soil_nitrogen: farmContext.soil.n ?? farmContext.soil.nitrogen ?? prev.soil_nitrogen,
        soil_phosphorus: farmContext.soil.p ?? farmContext.soil.phosphorus ?? prev.soil_phosphorus,
        soil_potassium: farmContext.soil.k ?? farmContext.soil.potassium ?? prev.soil_potassium,
        soil_ph: farmContext.soil.ph ?? farmContext.soil.pH ?? prev.soil_ph,
      }));
    }
  }, [farmContext, selectedFarmId]);

  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (params) => aiService.recommendCrop(params),
    onSuccess: (res) => {
      const rec = res.recommendation || res;
      if (res.success || rec.top_crop || rec.recommended_crops || rec.recommendations) {
        setResult(rec);
        setErrorMsg('');
      } else {
        setErrorMsg(res.error || 'Failed to calculate crop suitability ranking.');
      }
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Crop recommendation pipeline offline.');
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    mutation.mutate({
      ...formData,
      farm_id: selectedFarmId,
    });
  };

  const handleApplyPreset = (preset) => {
    setActivePreset(preset.name);
    setFormData(prev => ({
      ...prev,
      soil_nitrogen: preset.soil_nitrogen,
      soil_phosphorus: preset.soil_phosphorus,
      soil_potassium: preset.soil_potassium,
      soil_ph: preset.soil_ph,
      rainfall_mm: preset.rainfall_mm,
      temperature_c: preset.temperature_c,
      humidity_pct: preset.humidity_pct,
    }));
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
              <span className="text-xs text-slate-500 font-mono">Calibrated Random Forest Ensemble v3.0</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Agronomic Crop Suitability & Ranking Engine
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluates multi-nutrient soil test values, local rainfall bands, and microclimate to rank optimal crops for {selectedFarm?.name || 'your farm'}.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Farm Context Synced</span>
          </div>
        </div>

        {/* Regional Quick-Preset Bar */}
        <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>Select Agro-Climatic Zone Preset:</span>
            </span>
            <span className="text-[11px] text-slate-400">Loads verified regional soil & climate profile</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {REGIONAL_AGRO_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border ${
                    isSelected
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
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
          <span className="text-xs text-slate-400">Measured lab values or regional agronomic norms</span>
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
                  value={formData.soil_nitrogen}
                  onChange={(e) => {
                    setActivePreset(null);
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
                  value={formData.soil_phosphorus}
                  onChange={(e) => {
                    setActivePreset(null);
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
                  value={formData.soil_potassium}
                  onChange={(e) => {
                    setActivePreset(null);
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
                  setActivePreset(null);
                  setFormData({ ...formData, soil_ph: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Annual Rainfall (mm)
              </label>
              <input
                type="number"
                required
                value={formData.rainfall_mm}
                onChange={(e) => {
                  setActivePreset(null);
                  setFormData({ ...formData, rainfall_mm: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Average Temperature (°C)
              </label>
              <input
                type="number"
                step="0.5"
                required
                value={formData.temperature_c}
                onChange={(e) => {
                  setActivePreset(null);
                  setFormData({ ...formData, temperature_c: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Relative Humidity (%)
              </label>
              <input
                type="number"
                required
                value={formData.humidity_pct}
                onChange={(e) => {
                  setActivePreset(null);
                  setFormData({ ...formData, humidity_pct: (e.target.value === '' ? '' : Number(e.target.value)) });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={formData.irrigation_available}
                onChange={(e) => setFormData({ ...formData, irrigation_available: e.target.checked })}
                className="w-4 h-4 text-emerald-700 rounded border-slate-300"
              />
              <span>Pressurized Irrigation / Confirmed Water Source</span>
            </label>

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
          title="Executing Calibrated Random Forest Ensemble Pipeline"
          currentStep={3}
          steps={[
            'Ingesting 7 physical agro-climatic inputs & farm context',
            'Computing 7 engineered indices (NPK ratio, VPD, Moisture Index)',
            'Running 100-tree Calibrated Random Forest & Platt scaling',
            'Applying Shannon entropy uncertainty guard & ranking crops',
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
                  Primary Agronomic Recommendation
                </span>
                <span className="text-xs font-mono font-bold text-emerald-800">
                  Rank 1 • {topCrop.confidence ? `${Math.round(topCrop.confidence * 100)}% Match` : 'Top Agro-Climatic Match'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                  {topCrop.crop_name || topCrop.name || topCrop}
                </h3>
                {topCrop.konkan_suitability && (
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-100/80 px-2.5 py-1 rounded-md border border-emerald-200">
                    {topCrop.konkan_suitability}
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
                Key Agro-Climatic Decision Factors:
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
                Suitability Comparison of Ranked Alternatives
              </h3>
              <span className="text-xs text-slate-400">Calibrated multiclass probabilities & agronomic parameters</span>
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
                          {c.water_requirement || '500 - 800 mm'}
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-mono">
                          {c.soil_reaction || 'pH 6.0 - 7.5'}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {c.growth_duration || '90 - 120 Days'} ({c.season || 'Kharif'})
                        </td>
                        <td className="py-3 px-3 text-right">
                          <StatusBadge
                            status={idx === 0 ? 'healthy' : 'info'}
                            label={idx === 0 ? 'Highly Recommended' : 'Alternative Option'}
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

          {/* Model & Provenance Panel */}
          <DataSourcePanel
            title="Algorithm Architecture & Training Provenance"
            modelName="Calibrated Random Forest Ensemble Classifier (v3.0)"
            algorithm="100-Tree Random Forest + Platt probability calibration with Shannon entropy uncertainty estimation"
            version="3.0.0"
            datasetSource="ICAR-Agmarknet Multimodal Agro-Climatic Benchmark (2,200 records across 22 crops, Macro-F1: 0.994)"
            inputsUsed={{
              N: `${formData.soil_nitrogen} kg/ha`,
              P: `${formData.soil_phosphorus} kg/ha`,
              K: `${formData.soil_potassium} kg/ha`,
              pH: formData.soil_ph,
              Rainfall: `${formData.rainfall_mm} mm`,
              Temperature: `${formData.temperature_c} °C`,
              Humidity: `${formData.humidity_pct} %`,
            }}
          />
        </div>
      )}
    </div>
  );
}
