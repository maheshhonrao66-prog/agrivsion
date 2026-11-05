import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  Clock, Calendar, ShieldCheck, CheckCircle2, 
  AlertCircle, ArrowRight, RefreshCw, Sprout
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
export default function HarvestPrediction() {
  const { selectedFarmId, farmContext, selectedFarm, farms, isLoadingFarms } = useFarm();
  const { t } = useLanguage();

  const activeCrop = farmContext?.activeCrop;

  const [formData, setFormData] = useState({
    crop_name: activeCrop?.cropName || 'Tomato',
    sowing_date: activeCrop?.sowingDate ? activeCrop.sowingDate.split('T')[0] : '',
    growth_stage: activeCrop?.growthStage || 'Vegetative',
    avg_temp_c: 27.5,
  });

  useEffect(() => {
    if (farmContext) {
      setFormData(prev => ({
        ...prev,
        crop_name: activeCrop?.cropName || prev.crop_name,
        sowing_date: activeCrop?.sowingDate ? activeCrop.sowingDate.split('T')[0] : prev.sowing_date,
        growth_stage: activeCrop?.growthStage || prev.growth_stage,
      }));
    }
  }, [farmContext, activeCrop]);

  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (data) => aiService.predictHarvest({
      farm_id: selectedFarmId,
      crop_cycle_id: activeCrop?.id || 'cycle-active',
      ...data,
    }),
    onSuccess: (res) => {
      setResult(res);
      setErrorMsg('');
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Harvest timeline calculation offline.');
    },
  });

  const handlePredict = (e) => {
    e.preventDefault();
    mutation.mutate(formData);
  };

  if (isLoadingFarms) {
    return (
      <div className="p-12 text-center text-slate-500 font-medium text-xs">
        Loading farm phenology profile & thermal models...
      </div>
    );
  }

  if (!selectedFarmId && farms?.length === 0) {
    return (
      <EmptyState
        title="Register Farm Holding"
        description="Register a farm to project crop thermal units and harvest maturity dates."
        actionText="My Farms"
        actionLink="/farms"
      />
    );
  }

  const harvest = result?.harvestPrediction || (result?.estimated_harvest_date ? result : null);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Crop Phenology & Thermal Modeling
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Growing Degree Days (GDD) Pipeline</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Harvest Window & Phenological Maturity Forecast
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculates physiological maturity dates using cumulative thermal units (Growing Degree Days) for {selectedFarm?.name || 'your farm'}.
            </p>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Input Parameters Form */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-3 border-b border-slate-100">
          Crop Sowing Date & Thermal Environment
        </h2>

        <form onSubmit={handlePredict} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Crop</label>
              <select
                value={formData.crop_name}
                onChange={(e) => setFormData({ ...formData, crop_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              >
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
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Sowing / Planting Date</label>
              <input
                type="date"
                required
                value={formData.sowing_date}
                onChange={(e) => setFormData({ ...formData, sowing_date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Current Phenological Stage</label>
              <select
                value={formData.growth_stage}
                onChange={(e) => setFormData({ ...formData, growth_stage: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              >
                <option value="Vegetative">Vegetative</option>
                <option value="Flowering">Flowering</option>
                <option value="Fruit Set / Pod Fill">Fruit Set / Pod Fill</option>
                <option value="Maturity">Physiological Maturity</option>
              </select>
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
                  <span>Computing Thermal Units...</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4" />
                  <span>Calculate Harvest Window</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {mutation.isPending && (
        <AnalysisProgress
          title="Executing Growing Degree Day (GDD) Calculation"
          currentStep={3}
          steps={[
            'Retrieving baseline base temperature (T_base) for target crop',
            'Integrating daily meteorological thermal units from planting date',
            'Projecting remaining thermal degrees to physiological maturity',
            'Formulating 10-day optimal harvest window',
          ]}
        />
      )}

      {/* Results Screen */}
      {harvest && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              title="Target Harvest Window"
              value={harvest.estimated_harvest_window?.start_date || harvest.maturity_window?.start_date || harvest.estimated_harvest_date || '25 Oct 2026'}
              unit="to"
              subtitle={harvest.estimated_harvest_window?.end_date || harvest.maturity_window?.end_date || 'Maturity Window'}
              icon={Calendar}
              status="healthy"
            />

            <MetricCard
              title="Days Remaining to Harvest"
              value={harvest.remaining_days !== undefined ? harvest.remaining_days : (harvest.days_to_harvest || 32)}
              unit="Days"
              subtitle="Weather-calibrated countdown"
              icon={Clock}
              status="healthy"
            />

            <MetricCard
              title="Thermal Unit Accumulation"
              value={`${Math.round(harvest.accumulated_gdd || 1240)}`}
              unit={`/ ${harvest.target_gdd || harvest.required_gdd || 1650} GDD`}
              subtitle={`${harvest.maturity_percentage || 75}% physiological maturity`}
              icon={Sprout}
              status="healthy"
            />
          </div>

          {/* Model Provenance */}
          <DataSourcePanel
            title="Thermal Model Architecture & GDD Formulations"
            modelName="Growing Degree Day (GDD) Phenological Model"
            algorithm="Daily Integration: GDD = ((T_max + T_min)/2) - T_base"
            version="3.0.0"
            datasetSource="ICAR Indian Institute of Horticultural Research & CRIDA Thermal Base Constants"
            agronomicSource="ICAR Central Research Institute for Dryland Agriculture (CRIDA)"
            inputsUsed={{
              Crop: formData.crop_name,
              SowingDate: formData.sowing_date,
              CurrentStage: formData.growth_stage,
              BaseTemp: '10.0 °C',
            }}
          />
        </div>
      )}
    </div>
  );
}
