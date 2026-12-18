import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  FileText, CheckCircle2, AlertTriangle, ArrowRight, 
  ShieldCheck, Calendar, Camera, Printer, 
  Download, Filter, Search, Sprout
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { farmService } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';
import ErrorAlert from '../components/ErrorAlert';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Reports() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('history'); // history, outcome
  const [outcomeMsg, setOutcomeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [filterModule, setFilterModule] = useState('all');

  // Outcome Tracking state
  const [outcomeForm, setOutcomeForm] = useState({
    actual_yield_kg_per_acre: '',
    actual_harvest_date: new Date().toISOString().split('T')[0],
  });

  const { data, isLoading } = useQuery({
    queryKey: ['reports', selectedFarmId],
    queryFn: () => farmService.getReports(selectedFarmId),
    enabled: !!selectedFarmId,
  });

  const outcomeMutation = useMutation({
    mutationFn: (formData) => farmService.recordOutcome(selectedFarmId, formData),
    onSuccess: (res) => {
      setOutcomeMsg(res?.yieldOutcome?.errorPercentage != null ? `Outcome recorded. The yield prediction for this crop was off by ${res.yieldOutcome.errorPercentage}%.` : 'Outcome recorded.');
      queryClient.invalidateQueries(['reports', selectedFarmId]);
      setErrorMsg('');
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Failed to record harvest outcome.');
    },
  });

  const predictionHistory = data?.predictionHistory || [];

  const filteredHistory = filterModule === 'all'
    ? predictionHistory
    : predictionHistory.filter((item) => item.module_type === filterModule);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Audit Trail & Historical Archive
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Immutable Log</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Agronomic Reports & Post-Harvest Ground Truth
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete verifiable ledger of all model inferences, input parameter snapshots, and actual ground-truth field harvest outcomes.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Audit Sheet</span>
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-100 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors ${
              activeTab === 'history'
                ? 'bg-emerald-50 text-emerald-900 font-bold border border-emerald-200'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Prediction Ledger ({predictionHistory.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('outcome')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors ${
              activeTab === 'outcome'
                ? 'bg-emerald-50 text-emerald-900 font-bold border border-emerald-200'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Log Actual Harvest Outcome
          </button>
        </div>
      </div>

      {outcomeMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{outcomeMsg}</span>
        </div>
      )}

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Tab 1: Historical Predictions Archive */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Immutable AI Inference Records
            </h2>

            {/* Filter */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400 font-medium">Filter Module:</span>
              <select
                value={filterModule}
                onChange={(e) => setFilterModule(e.target.value)}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-semibold text-slate-700"
              >
                <option value="all">All Modules</option>
                <option value="crop_recommendation">Crop Recommendation</option>
                <option value="fertilizer_advisor">Fertilizer Advisor</option>
                <option value="disease_detection">Disease Detection</option>
                <option value="pest_detection">Pest Detection</option>
                <option value="weed_detection">Weed Detection</option>
                <option value="yield_prediction">Yield Prediction</option>
                <option value="harvest_prediction">Harvest Time</option>
              </select>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner message="Retrieving historical inference records..." />
            </div>
          ) : filteredHistory.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {filteredHistory.map((item, idx) => {
                let result = {};
                let inputs = {};
                try {
                  result = JSON.parse(item.result_json || '{}');
                  inputs = JSON.parse(item.input_snapshot_json || '{}');
                } catch {
                  result = {};
                  inputs = {};
                }

                return (
                  <div key={item.id || idx} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-slate-900 text-xs sm:text-sm capitalize">
                          {item.module_type?.replace(/_/g, ' ')}
                        </span>
                        <StatusBadge status="neutral" label={item.model_name || 'Production Pipeline'} size="sm" />
                      </div>

                      <span className="text-[11px] text-slate-400 font-mono">
                        {item.created_at ? new Date(item.created_at).toLocaleString() : 'Recent'}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60 text-xs text-slate-700 space-y-1 font-mono">
                      <div>
                        <strong>Output:</strong> {JSON.stringify(result).slice(0, 160)}...
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <strong>Inputs Snapshot:</strong> {JSON.stringify(inputs).slice(0, 140)}...
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400 space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <p>No historical records matching this module.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Log Actual Harvest Outcome */}
      {activeTab === 'outcome' && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Post-Harvest Ground Truth Logging
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter actual harvest quantities realized in the field. AgriVision AI uses this ground truth to compute residual error, audit model calibration, and eliminate AI drift.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const activeCropId = farmContext?.activeCrop?.id;
              if (!activeCropId) { setErrorMsg('Add an active crop to this farm (My Farms > Crops) before recording an outcome.'); return; }
              outcomeMutation.mutate({
                crop_cycle_id: activeCropId,
                actual_harvest_date: outcomeForm.actual_harvest_date,
                actual_yield_kg_per_acre: Number(outcomeForm.actual_yield_kg_per_acre),
              });
            }}
            className="space-y-4 max-w-lg text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1">Target Crop Holding</label>
              <input
                type="text"
                disabled
                value={farmContext?.activeCrop ? `${farmContext.activeCrop.cropName} (${selectedFarm?.name || 'selected farm'})` : 'No active crop on this farm'}
                className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg font-bold text-slate-600"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1">Actual Harvest Date</label>
              <input
                type="date"
                required
                value={outcomeForm.actual_harvest_date}
                onChange={(e) => setOutcomeForm({ ...outcomeForm, actual_harvest_date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1">
                Actual Yield Obtained (kg/acre)
              </label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={outcomeForm.actual_yield_kg_per_acre}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, actual_yield_kg_per_acre: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-slate-900 pr-24"
                />
                <span className="absolute right-3 top-2 text-[11px] text-slate-400 font-mono">
                  {outcomeForm.actual_yield_kg_per_acre ? `≈ ${(Number(outcomeForm.actual_yield_kg_per_acre) / 100).toFixed(1)} qtl/ac` : 'kg/acre'}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={outcomeMutation.isPending || !farmContext?.activeCrop}
              className="w-full py-2.5 disabled:opacity-50 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold shadow-xs transition-colors"
            >
              {outcomeMutation.isPending ? 'Logging Ground Truth...' : 'Record Ground Truth & Audit Accuracy'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
