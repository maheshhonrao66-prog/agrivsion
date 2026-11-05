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

export default function FertilizerAdvisor() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const soil = farmContext?.soil;
  const activeCrop = farmContext?.activeCrop;

  const [formData, setFormData] = useState({
    farm_id: selectedFarmId || '',
    crop_name: activeCrop?.cropName || '',
    target_yield_kg_per_acre: activeCrop?.targetYieldKg ?? '',
    area_acres: activeCrop?.areaAcres ?? selectedFarm?.total_area_acres ?? '',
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
        area_acres: activeCrop?.areaAcres ?? selectedFarm?.total_area_acres ?? prev.area_acres,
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
    onSuccess: (res) => {
      if (res.success || res.fertilizer_recommendation || res.fertilizerPlan) {
        setResult(res);
        setErrorMsg('');
      } else {
        setErrorMsg(res.error || 'Failed to compute fertilizer dosage.');
      }
    },
    onError: (err) => {
      const msg = err.response?.data?.message || err.response?.data?.error || err.message || 'Fertilizer calculation engine offline.';
      setErrorMsg(msg);
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    mutation.mutate({
      ...formData,
      farm_id: selectedFarmId || undefined,
      area_acres: parseFloat(formData.area_acres) || 1.0,
      target_yield_kg_per_acre: parseFloat(formData.target_yield_kg_per_acre) || 1000,
      soil_nitrogen_kg_ha: formData.soil_nitrogen_kg_ha !== '' ? parseFloat(formData.soil_nitrogen_kg_ha) : undefined,
      soil_phosphorus_kg_ha: formData.soil_phosphorus_kg_ha !== '' ? parseFloat(formData.soil_phosphorus_kg_ha) : undefined,
      soil_potassium_kg_ha: formData.soil_potassium_kg_ha !== '' ? parseFloat(formData.soil_potassium_kg_ha) : undefined,
      soil_ph: formData.soil_ph !== '' ? parseFloat(formData.soil_ph) : 6.8,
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
              <span className="text-xs text-slate-500 font-mono">ICAR-AICRP STCR Formulations</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Scientific Fertilizer Prescription Advisor
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculates targeted-yield nutrient requirements and split fertilizer dosages based on verified ICAR STCR stoichiometry.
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
                <option value="Rice (Paddy)">Rice (Paddy)</option>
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
          title="Calculating ICAR-AICRP STCR Targeted Yield Prescription"
          currentStep={3}
          steps={[
            'Validating soil test measurements (N, P, K, pH) and target yield',
            'Applying ICAR Soil Test Crop Response targeted yield equations',
            'Computing stoichiometric split dosage for Urea, DAP, and MOP',
            'Integrating secondary micronutrients and biofertilizer synergy',
          ]}
        />
      )}

      {/* Results Screen */}
      {result && (
        <div className="space-y-6">
          {/* Commercial 50-kg Bags Cards */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Recommended Commercial Fertilizer Prescription
                </h3>
                <p className="text-xs text-slate-500">
                  Total requirement for {formData.area_acres} Acres to achieve {formData.target_yield_kg_per_acre} kg/acre target yield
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
                <div className="text-slate-500 text-[11px]">Soil test: {formData.soil_nitrogen_kg_ha} kg/ha</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Phosphate (P2O5)</div>
                <div className="text-base font-bold text-slate-900">
                  {nutrientNeeds.phosphorus_p2o5 ?? '—'} kg (calculated demand)
                </div>
                <div className="text-slate-500 text-[11px]">Soil test: {formData.soil_phosphorus_kg_ha} kg/ha</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Potash (K2O)</div>
                <div className="text-base font-bold text-slate-900">
                  {nutrientNeeds.potassium_k2o ?? '—'} kg (calculated demand)
                </div>
                <div className="text-slate-500 text-[11px]">Soil test: {formData.soil_potassium_kg_ha} kg/ha</div>
              </div>
            </div>
          </div>

          {/* Split Application & Stage Guidance */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-3 border-b border-slate-100 flex items-center justify-between">
              <span>Scientific Split Application & Timing Protocol</span>
              <span className="text-xs font-normal text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Stage: {formData.growth_stage || 'Active Stage'}
              </span>
            </h3>
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-100 rounded-xl space-y-1">
              <div className="text-xs font-bold text-emerald-900">Current Stage Action:</div>
              <p className="text-xs text-emerald-800 leading-relaxed">
                {result?.fertilizer_recommendation?.stage_application?.action_note || 'Follow recommended split schedule.'}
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
                    <span>🌱 Certified Biofertilizer Inoculants</span>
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
            title="Agronomic Model Architecture & Provenance"
            modelName="ICAR-AICRP Soil Test Crop Response (STCR) Engine"
            algorithm="Deterministic STCR targeted yield equations + elemental stoichiometry balancing"
            version="3.0.0"
            datasetSource="ICAR-AICRP STCR National Database & State Agricultural University Calibration"
            agronomicSource="ICAR Indian Institute of Soil Science (IISS) & CReSA"
            inputsUsed={{
              Crop: formData.crop_name,
              Area: `${formData.area_acres} Acres`,
              TargetYield: `${formData.target_yield_kg_per_acre} kg/acre`,
              SoilN: `${formData.soil_nitrogen_kg_ha} kg/ha`,
              SoilP: `${formData.soil_phosphorus_kg_ha} kg/ha`,
              SoilK: `${formData.soil_potassium_kg_ha} kg/ha`,
              SoilpH: formData.soil_ph,
            }}
          />
        </div>
      )}
    </div>
  );
}
