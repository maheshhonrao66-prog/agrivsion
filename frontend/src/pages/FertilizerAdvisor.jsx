import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  FlaskConical, CheckCircle2, AlertTriangle, ArrowRight, 
  HelpCircle, Sprout, Calendar, ShieldCheck, RefreshCw, Info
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

export default function FertilizerAdvisor() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const soil = farmContext?.soil;
  const activeCrop = farmContext?.activeCrop;

  const [formData, setFormData] = useState({
    farm_id: selectedFarmId || '',
    crop_name: activeCrop?.cropName || '',
    target_yield_kg_per_acre: activeCrop?.targetYieldKg ?? '',
    area_acres: activeCrop?.areaAcres ?? farmContext?.farmSizeAcres ?? '',
    growth_stage: activeCrop?.growthStage || '',
    soil_nitrogen_kg_ha: soil?.n ?? soil?.nitrogen ?? '',
    soil_phosphorus_kg_ha: soil?.p ?? soil?.phosphorus ?? '',
    soil_potassium_kg_ha: soil?.k ?? soil?.potassium ?? '',
    soil_ph: soil?.ph ?? soil?.pH ?? '',
  });

  useEffect(() => {
    if (farmContext) {
      setFormData(prev => ({
        ...prev,
        farm_id: selectedFarmId || prev.farm_id,
        crop_name: activeCrop?.cropName || prev.crop_name,
        target_yield_kg_per_acre: activeCrop?.targetYieldKg ?? prev.target_yield_kg_per_acre,
        area_acres: activeCrop?.areaAcres ?? farmContext?.farmSizeAcres ?? prev.area_acres,
        growth_stage: activeCrop?.growthStage || prev.growth_stage,
        soil_nitrogen_kg_ha: soil?.n ?? soil?.nitrogen ?? prev.soil_nitrogen_kg_ha,
        soil_phosphorus_kg_ha: soil?.p ?? soil?.phosphorus ?? prev.soil_phosphorus_kg_ha,
        soil_potassium_kg_ha: soil?.k ?? soil?.potassium ?? prev.soil_potassium_kg_ha,
        soil_ph: soil?.ph ?? soil?.pH ?? prev.soil_ph,
      }));
    }
  }, [farmContext, selectedFarmId, activeCrop, soil, selectedFarm]);

  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (params) => aiService.adviseFertilizer(params),
    onSuccess: (res) => { setResult(res); setErrorMsg(''); },
    onError: (err) => { setResult(null); setErrorMsg(err.message); },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const num = (v) => (v === '' || v === null || v === undefined ? undefined : parseFloat(v));
    mutation.mutate({
      farm_id: selectedFarmId || undefined,
      crop_name: formData.crop_name,
      growth_stage: formData.growth_stage,
      area_acres: num(formData.area_acres),
      target_yield_q_per_acre: num(formData.target_yield_kg_per_acre) !== undefined ? num(formData.target_yield_kg_per_acre) / 100 : undefined,
      soil_nitrogen_kg_ha: num(formData.soil_nitrogen_kg_ha),
      soil_phosphorus_kg_ha: num(formData.soil_phosphorus_kg_ha),
      soil_potassium_kg_ha: num(formData.soil_potassium_kg_ha),
      soil_ph: num(formData.soil_ph),
    });
  };

  const rec = result?.fertilizer_recommendation || result?.fertilizerPlan?.commercial_bags || result?.commercial_bags;
  const commercialBags = {
    urea_50kg_bags: rec?.urea_bags_50kg !== undefined ? Math.round(rec.urea_bags_50kg * 10) / 10 : rec?.urea_50kg_bags,
    dap_50kg_bags: rec?.dap_bags_50kg !== undefined ? Math.round(rec.dap_bags_50kg * 10) / 10 : rec?.dap_50kg_bags,
    mop_50kg_bags: rec?.mop_bags_50kg !== undefined ? Math.round(rec.mop_bags_50kg * 10) / 10 : rec?.mop_50kg_bags,
  };

  const nutrientNeeds = {
    nitrogen_n: result?.elemental_nutrient_demand?.pure_nitrogen_n_kg ?? result?.nutrient_requirements_kg_per_acre?.nitrogen_n,
    phosphorus_p2o5: result?.elemental_nutrient_demand?.pure_phosphorus_p2o5_kg ?? result?.nutrient_requirements_kg_per_acre?.phosphorus_p2o5,
    potassium_k2o: result?.elemental_nutrient_demand?.pure_potassium_k2o_kg ?? result?.nutrient_requirements_kg_per_acre?.potassium_k2o,
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Nutrient Management Suite
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">STCR targeted-yield equations</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Fertilizer Advisor
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculates N, P₂O₅ and K₂O needs from your soil test and target yield with Soil Test Crop Response (STCR) equations, then converts them to urea, DAP and MOP. Constants are generic for some crops; confirm with your soil-testing lab.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Farm soil test prefilled when available</span>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Input Parameters Form */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Field Specifications & Measured Soil Fertility
          </h2>
          <span className="text-xs text-slate-400">Strictly separates measured soil test from calculated dosage</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                <option value="Rice">Rice (Paddy)</option>
                <option value="Onion">Onion</option>
                <option value="Chickpea">Chickpea</option>
                <option value="Groundnut">Groundnut</option>
                <option value="Soybean">Soybean</option>
                <option value="Maize">Maize</option>
                <option value="Sugarcane">Sugarcane</option>
                <option value="Potato">Potato</option>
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
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Target Yield (kg/acre)</label>
              <input
                type="number"
                min="10"
                required
                value={formData.target_yield_kg_per_acre}
                onChange={(e) => setFormData({ ...formData, target_yield_kg_per_acre: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Growth Stage</label>
              <select
                required
                value={formData.growth_stage}
                onChange={(e) => setFormData({ ...formData, growth_stage: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              >
                <option value="" disabled>Select growth stage</option>
                <option value="Basal / Planting">Basal / Planting (Sowing)</option>
                <option value="Vegetative">Vegetative (Active Foliage)</option>
                <option value="Flowering / Pod">Flowering / Fruit Formation</option>
                <option value="Maturity">Maturity / Ripening</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Soil N (kg/ha)</label>
              <input
                type="number"
                min="0"
                required
                value={formData.soil_nitrogen_kg_ha}
                onChange={(e) => setFormData({ ...formData, soil_nitrogen_kg_ha: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Soil P (kg/ha)</label>
              <input
                type="number"
                min="0"
                required
                value={formData.soil_phosphorus_kg_ha}
                onChange={(e) => setFormData({ ...formData, soil_phosphorus_kg_ha: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Soil K (kg/ha)</label>
              <input
                type="number"
                min="0"
                required
                value={formData.soil_potassium_kg_ha}
                onChange={(e) => setFormData({ ...formData, soil_potassium_kg_ha: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Soil pH</label>
              <input
                type="number"
                step="0.1"
                min="3.0"
                max="10.5"
                required
                value={formData.soil_ph}
                onChange={(e) => setFormData({ ...formData, soil_ph: e.target.value })}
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
                  <span>Calculating STCR Equation...</span>
                </>
              ) : (
                <>
                  <FlaskConical className="w-4 h-4" />
                  <span>Generate Fertilizer Prescription</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {mutation.isPending && (
        <AnalysisProgress
          title="Calculating fertilizer plan"
          currentStep={2}
          steps={[
            'Checking soil test values and target yield',
            'Applying STCR targeted-yield equations',
            'Converting nutrients to urea, DAP and MOP',
          ]}
        />
      )}

      {/* Results Screen */}
      {result && (
        <div className="space-y-6">
          <ResultNotes warnings={[...(result.warnings || []), result.rule_note].filter(Boolean)} />
          {/* Commercial 50-kg Bags Cards */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Recommended Commercial Fertilizer Prescription
                </h3>
                <p className="text-xs text-slate-500">
                  Total for {result.farm_area_acres} acres at a target of {result.target_yield_q_per_acre} q/acre
                </p>
              </div>

              <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                Commercial 50-kg Bags
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Urea */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Urea (46% Nitrogen)
                </div>
                <div className="text-3xl font-black text-slate-900">
                  {commercialBags.urea_50kg_bags ?? '—'}{' '}
                  <span className="text-sm font-normal text-slate-500">Bags</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {commercialBags.urea_50kg_bags != null ? `${Math.round(commercialBags.urea_50kg_bags * 50)} kg total` : 'No dosage returned'}
                </div>
              </div>

              {/* DAP */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  DAP (18% N, 46% P2O5)
                </div>
                <div className="text-3xl font-black text-slate-900">
                  {commercialBags.dap_50kg_bags ?? '—'}{' '}
                  <span className="text-sm font-normal text-slate-500">Bags</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {commercialBags.dap_50kg_bags != null ? `${Math.round(commercialBags.dap_50kg_bags * 50)} kg total` : 'No dosage returned'}
                </div>
              </div>

              {/* MOP */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  MOP (60% Potash K2O)
                </div>
                <div className="text-3xl font-black text-slate-900">
                  {commercialBags.mop_50kg_bags ?? '—'}{' '}
                  <span className="text-sm font-normal text-slate-500">Bags</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {commercialBags.mop_50kg_bags != null ? `${Math.round(commercialBags.mop_50kg_bags * 50)} kg total` : 'No dosage returned'}
                </div>
              </div>
            </div>
          </div>

          {/* Measured Soil Values vs Target Demands */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-3 border-b border-slate-100">
              Calculated Elemental Nutrient Demand
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Elemental Nitrogen (N)</div>
                <div className="text-base font-bold text-slate-900">
                  {nutrientNeeds.nitrogen_n ?? '—'} kg (calculated demand)
                </div>
                <div className="text-slate-500 text-[11px]">Soil test: {result.soil_inputs_used?.soil_n_kg_ha} kg/ha</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Phosphate (P2O5)</div>
                <div className="text-base font-bold text-slate-900">
                  {nutrientNeeds.phosphorus_p2o5 ?? '—'} kg (calculated demand)
                </div>
                <div className="text-slate-500 text-[11px]">Soil test: {result.soil_inputs_used?.soil_p_kg_ha} kg/ha</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Potash (K2O)</div>
                <div className="text-base font-bold text-slate-900">
                  {nutrientNeeds.potassium_k2o ?? '—'} kg (calculated demand)
                </div>
                <div className="text-slate-500 text-[11px]">Soil test: {result.soil_inputs_used?.soil_k_kg_ha} kg/ha</div>
              </div>
            </div>
          </div>

          {/* Split Application & Stage Guidance */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-3 border-b border-slate-100 flex items-center justify-between">
              <span>Scientific Split Application & Timing Protocol</span>
              <span className="text-xs font-normal text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Stage: {result.growth_stage}
              </span>
            </h3>
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-100 rounded-xl space-y-1">
              <div className="text-xs font-bold text-emerald-900">Current Stage Action:</div>
              <p className="text-xs text-emerald-800 leading-relaxed">
                {result?.fertilizer_recommendation?.stage_application?.action_note || '—'}
              </p>
            </div>
            {result?.fertilizer_recommendation?.application_guidance && (
              <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
                {result.fertilizer_recommendation.application_guidance.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Secondary Micronutrients & Biofertilizers */}
          {(result?.fertilizer_recommendation?.micronutrients?.length > 0 || result?.fertilizer_recommendation?.recommended_biofertilizers?.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {result?.fertilizer_recommendation?.micronutrients?.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
                  <div className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🔬 Secondary & Micronutrients</span>
                  </div>
                  <ul className="text-xs text-slate-700 space-y-2">
                    {result.fertilizer_recommendation.micronutrients.map((m, idx) => (
                      <li key={idx} className="p-2 bg-slate-50 rounded-lg border border-slate-100">{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result?.fertilizer_recommendation?.recommended_biofertilizers?.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
                  <div className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🌱 Biofertilizers</span>
                  </div>
                  <ul className="text-xs text-slate-700 space-y-2">
                    {result.fertilizer_recommendation.recommended_biofertilizers.map((b, idx) => (
                      <li key={idx} className="p-2 bg-emerald-50/60 rounded-lg border border-emerald-100 text-emerald-900 font-medium">
                        {b} — Soil application or seed coating enhances nutrient uptake efficiency.
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Model & Agronomic Rule Provenance */}
          <DataSourcePanel
            title="Method and inputs"
            modelName={result.methodology || 'STCR targeted-yield equations'}
            algorithm={result.rule_source === 'crop-specific' ? 'Crop-specific constants' : 'Generic constants'}
            datasetSource="Constants stored in the ML service rule file; capped at agronomic upper limits"
            inputsUsed={{
              Crop: result.crop,
              Area: `${result.farm_area_acres} acres`,
              'Target yield': `${result.target_yield_q_per_acre} q/acre`,
              'Soil N': `${result.soil_inputs_used?.soil_n_kg_ha} kg/ha`,
              'Soil P': `${result.soil_inputs_used?.soil_p_kg_ha} kg/ha`,
              'Soil K': `${result.soil_inputs_used?.soil_k_kg_ha} kg/ha`,
              'Soil pH': result.soil_inputs_used?.soil_ph,
              ...(result.evidence?.soilSource ? { 'Soil data': result.evidence.soilSource } : {}),
            }}
          />
        </div>
      )}
    </div>
  );
}
