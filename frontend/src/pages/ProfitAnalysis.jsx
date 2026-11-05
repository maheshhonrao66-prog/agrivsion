import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  Calculator, ArrowRight, DollarSign, PieChart, 
  CheckCircle2, TrendingUp, RefreshCw, BarChart3, AlertCircle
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

export default function ProfitAnalysis() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const activeCrop = farmContext?.activeCrop;

  const [costs, setCosts] = useState({
    seed_cost: 4500,
    fertilizer_cost: 6500,
    pesticide_cost: 3000,
    labor_cost: 8500,
    irrigation_machinery_cost: 3500,
    other_costs: 1500,
    estimated_yield_kg: 8500,
    market_price_per_kg: 24.5,
  });

  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (data) => aiService.calculateProfit({
      farm_id: selectedFarmId,
      crop_cycle_id: activeCrop?.id || 'cycle-active',
      ...data,
    }),
    onSuccess: (res) => {
      setResult(res.profitAnalysis);
      setErrorMsg('');
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Financial calculation failed.');
    },
  });

  const handleCalculate = (e) => {
    e.preventDefault();
    mutation.mutate(costs);
  };

  if (!selectedFarmId) {
    return (
      <EmptyState
        title="Select Active Farm Holding"
        description="Select or register a farm to run crop financial and ROI accounting models."
        actionText="My Farms"
        actionLink="/farms"
      />
    );
  }

  const totalCost = (costs.seed_cost || 0) + (costs.fertilizer_cost || 0) + (costs.pesticide_cost || 0) + (costs.labor_cost || 0) + (costs.irrigation_machinery_cost || 0) + (costs.other_costs || 0);
  const grossRevenue = (costs.estimated_yield_kg || 0) * (costs.market_price_per_kg || 0);
  const netProfit = grossRevenue - totalCost;
  const roiPct = totalCost > 0 ? ((netProfit / totalCost) * 100).toFixed(1) : 0;
  const breakEvenPrice = costs.estimated_yield_kg > 0 ? (totalCost / costs.estimated_yield_kg).toFixed(1) : 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Financial AgTech Suite
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Cost of Cultivation (CoC) Engine</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Farm Profit, Net Revenue & Break-Even Analysis
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Precision mathematical accounting of crop input costs, gross realization, net profitability, and minimum break-even selling thresholds.
            </p>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={handleCalculate} />}

      {/* Input Parameters: Operational Costs & Yield */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-3 border-b border-slate-100">
          Cultivation Expenses & Expected Output Realization
        </h2>

        <form onSubmit={handleCalculate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Seeds / Nursery (₹)</label>
              <input
                type="number"
                required
                value={costs.seed_cost}
                onChange={(e) => setCosts({ ...costs, seed_cost: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Fertilizers & Nutrients (₹)</label>
              <input
                type="number"
                required
                value={costs.fertilizer_cost}
                onChange={(e) => setCosts({ ...costs, fertilizer_cost: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Plant Protection / Sprays (₹)</label>
              <input
                type="number"
                required
                value={costs.pesticide_cost}
                onChange={(e) => setCosts({ ...costs, pesticide_cost: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Manual Labor & Weeding (₹)</label>
              <input
                type="number"
                required
                value={costs.labor_cost}
                onChange={(e) => setCosts({ ...costs, labor_cost: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Tractor & Irrigation Power (₹)</label>
              <input
                type="number"
                required
                value={costs.irrigation_machinery_cost}
                onChange={(e) => setCosts({ ...costs, irrigation_machinery_cost: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Post-Harvest & Transport (₹)</label>
              <input
                type="number"
                required
                value={costs.other_costs}
                onChange={(e) => setCosts({ ...costs, other_costs: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Total Expected Yield (kg)</label>
              <input
                type="number"
                required
                value={costs.estimated_yield_kg}
                onChange={(e) => setCosts({ ...costs, estimated_yield_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Realized Selling Rate (₹ / kg)</label>
              <input
                type="number"
                step="0.5"
                required
                value={costs.market_price_per_kg}
                onChange={(e) => setCosts({ ...costs, market_price_per_kg: Number(e.target.value) })}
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
                  <span>Calculating Economics...</span>
                </>
              ) : (
                <>
                  <Calculator className="w-4 h-4" />
                  <span>Evaluate Financial Return</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Financial Results Screen */}
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <MetricCard
            title="Total Production Cost"
            value={`₹${totalCost.toLocaleString('en-IN')}`}
            subtitle="All inputs, labor & machinery"
            icon={DollarSign}
            status="neutral"
          />

          <MetricCard
            title="Gross Revenue Realized"
            value={`₹${grossRevenue.toLocaleString('en-IN')}`}
            subtitle={`${costs.estimated_yield_kg} kg @ ₹${costs.market_price_per_kg}/kg`}
            icon={TrendingUp}
            status="healthy"
          />

          <MetricCard
            title="Net Farm Profit"
            value={`₹${netProfit.toLocaleString('en-IN')}`}
            subtitle={`Net margin after all expenses`}
            icon={TrendingUp}
            status={netProfit > 0 ? 'healthy' : 'danger'}
          />

          <MetricCard
            title="Return on Investment (ROI)"
            value={`${roiPct}%`}
            subtitle={`Break-even rate: ₹${breakEvenPrice}/kg`}
            icon={BarChart3}
            status={Number(roiPct) > 30 ? 'healthy' : 'warning'}
          />
        </div>

        {/* Model Provenance */}
        <DataSourcePanel
          title="Financial Accounting Methodology & ICAR Formulations"
          modelName="Cost of Cultivation (CoC) Comprehensive Scheme"
          algorithm="Deterministic Microeconomic Balance: Revenue = (Yield * Rate); Profit = Revenue - Costs"
          version="1.0.0"
          datasetSource="Commission for Agricultural Costs and Prices (CACP) Cost of Cultivation Guidelines"
          agronomicSource="Ministry of Agriculture & Farmers Welfare, Government of India"
          inputsUsed={{
            TotalCosts: `₹${totalCost}`,
            ExpectedProduction: `${costs.estimated_yield_kg} kg`,
            AssumedSellingRate: `₹${costs.market_price_per_kg}/kg`,
          }}
        />
      </div>
    </div>
  );
}
