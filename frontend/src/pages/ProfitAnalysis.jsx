import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, IndianRupee, TrendingUp, BarChart3, RefreshCw } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { aiService } from '../services/api';
import MetricCard from '../components/MetricCard';
import ErrorAlert from '../components/ErrorAlert';
import ResultNotes from '../components/ResultNotes';

const COSTS = [
  ['seed_cost', 'Seeds / nursery (₹)'],
  ['fertilizer_cost', 'Fertilizers (₹)'],
  ['pesticide_cost', 'Plant protection (₹)'],
  ['labor_cost', 'Labour (₹)'],
  ['irrigation_machinery_cost', 'Machinery & irrigation (₹)'],
  ['other_costs', 'Transport & other (₹)'],
];
const EMPTY = { seed_cost: '', fertilizer_cost: '', pesticide_cost: '', labor_cost: '', irrigation_machinery_cost: '', other_costs: '', estimated_yield_kg: '', market_price_per_kg: '' };
const inr = (v) => (v == null ? '—' : `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);

export default function ProfitAnalysis() {
  const { selectedFarmId, farmContext } = useFarm();
  const activeCrop = farmContext?.activeCrop;
  const queryClient = useQueryClient();

  const [form, setForm] = useState(EMPTY);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => { setForm(EMPTY); setResult(null); }, [selectedFarmId]);

  const history = useQuery({
    queryKey: ['profit-history', selectedFarmId],
    queryFn: () => aiService.getProfitHistory(selectedFarmId),
    enabled: Boolean(selectedFarmId),
  });

  const mutation = useMutation({
    mutationFn: (data) => aiService.calculateProfit(data),
    onSuccess: (res) => {
      setResult(res.profitAnalysis);
      setErrorMsg('');
      queryClient.invalidateQueries({ queryKey: ['profit-history', selectedFarmId] });
    },
    onError: (err) => { setResult(null); setErrorMsg(err.message); },
  });

  const handleCalculate = (e) => {
    e.preventDefault();
    const payload = {
      farm_id: selectedFarmId || undefined,
      crop_cycle_id: activeCrop?.id || undefined,
      crop_name: activeCrop?.cropName || undefined,
      area_acres: activeCrop?.areaAcres || undefined,
    };
    for (const [k, v] of Object.entries(form)) if (v !== '') payload[k] = Number(v);
    mutation.mutate(payload);
  };

  const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold';
  const label = 'block text-xs font-bold text-slate-700 uppercase mb-1';
  const rows = history.data?.profitHistory || history.data?.analyses || history.data?.history || [];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Farm finance
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">Profit & Break-even</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Enter your own costs, expected yield and selling price. Revenue = yield × price; profit = revenue − costs.
          {selectedFarmId ? ' Results are saved to the selected farm.' : ' No farm selected, so nothing is saved.'}
        </p>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6">
        <form onSubmit={handleCalculate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {COSTS.map(([k, l]) => (
              <div key={k}>
                <label className={label}>{l}</label>
                <input type="number" min="0" step="any" placeholder="0" value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={input} />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Expected total yield (kg)</label>
              <input type="number" min="1" step="any" required value={form.estimated_yield_kg}
                onChange={(e) => setForm({ ...form, estimated_yield_kg: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Selling price (₹ / kg)</label>
              <input type="number" min="0.01" step="any" required value={form.market_price_per_kg}
                onChange={(e) => setForm({ ...form, market_price_per_kg: e.target.value })} className={input} />
            </div>
          </div>
          <div className="pt-2 flex justify-end">
            <button type="submit" disabled={mutation.isPending}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50">
              {mutation.isPending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-4 h-4" />}
              <span>{mutation.isPending ? 'Calculating...' : 'Calculate'}</span>
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <MetricCard title="Total cost" value={inr(result.total_cost)} subtitle="All entered costs" icon={IndianRupee} status="neutral" />
            <MetricCard title="Revenue" value={inr(result.projected_revenue)}
              subtitle={`${result.estimated_yield_kg} kg × ₹${result.market_price_per_kg}/kg`} icon={TrendingUp} status="neutral" />
            <MetricCard title="Net profit" value={inr(result.projected_profit)} subtitle="Revenue minus costs"
              icon={TrendingUp} status={result.projected_profit >= 0 ? 'healthy' : 'danger'} />
            <MetricCard title="Return on cost" value={result.roi_percentage == null ? '—' : `${result.roi_percentage}%`}
              subtitle={`Break-even price ₹${result.break_even_price}/kg`} icon={BarChart3}
              status={result.projected_profit >= 0 ? 'healthy' : 'warning'} />
          </div>
          <ResultNotes
            warnings={result.costs_not_entered?.length
              ? [`Not entered (counted as ₹0): ${result.costs_not_entered.map((c) => c.replace(/_/g, ' ')).join(', ')}.`]
              : []}
            note={`Break-even yield at this price: ${result.break_even_yield_kg} kg.`}
          />
        </div>
      )}

      {selectedFarmId && rows.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 overflow-x-auto">
          <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">Saved calculations</h2>
          <table className="w-full text-xs">
            <thead className="text-slate-500 text-left">
              <tr><th className="py-1 pr-3">Date</th><th className="pr-3">Crop</th><th className="pr-3">Cost</th><th className="pr-3">Revenue</th><th className="pr-3">Profit</th><th>ROI</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.slice(0, 10).map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 pr-3">{r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}</td>
                  <td className="pr-3">{r.crop_name || '—'}</td>
                  <td className="pr-3">{inr(r.total_cost)}</td>
                  <td className="pr-3">{inr(r.projected_revenue)}</td>
                  <td className="pr-3">{inr(r.projected_profit)}</td>
                  <td>{r.roi_percentage != null ? `${Number(r.roi_percentage).toFixed(1)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
