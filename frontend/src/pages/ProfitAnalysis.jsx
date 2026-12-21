import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, IndianRupee, TrendingUp, BarChart3, RefreshCw, CalendarClock, ShieldAlert, Sparkles } from 'lucide-react';
import { ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { useFarm } from '../context/FarmContext';
import { aiService } from '../services/api';
import MetricCard from '../components/MetricCard';
import ErrorAlert from '../components/ErrorAlert';
import ResultNotes from '../components/ResultNotes';
import { TechOnly } from '../hooks/useTechDetails';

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
const inrShort = (v) => {
  const n = Number(v);
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
  return `₹${Math.round(n)}`;
};
const CROPS = ['Tomato', 'Onion', 'Potato', 'Wheat', 'Rice', 'Paddy', 'Maize', 'Soybean', 'Cotton', 'Chana', 'Tur', 'Moong', 'Urad', 'Bajra', 'Jowar', 'Groundnut', 'Mustard', 'Brinjal', 'Bhindi', 'Cabbage', 'Cauliflower', 'Green Chilli', 'Garlic', 'Ginger', 'Banana', 'Grapes', 'Pomegranate', 'Turmeric'];

export default function ProfitAnalysis() {
  const { selectedFarmId, farmContext } = useFarm();
  const activeCrop = farmContext?.activeCrop;
  const queryClient = useQueryClient();

  const [form, setForm] = useState(EMPTY);
  const [cropName, setCropName] = useState(activeCrop?.cropName || '');
  const [yieldUncertainty, setYieldUncertainty] = useState(15);
  const [result, setResult] = useState(null);
  const [outlook, setOutlook] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => { setForm(EMPTY); setResult(null); setOutlook(null); }, [selectedFarmId]);
  useEffect(() => { if (activeCrop?.cropName) setCropName(activeCrop.cropName); }, [activeCrop?.cropName]);

  const history = useQuery({
    queryKey: ['profit-history', selectedFarmId],
    queryFn: () => aiService.getProfitHistory(selectedFarmId),
    enabled: Boolean(selectedFarmId),
  });

  const mutation = useMutation({
    mutationFn: (data) => aiService.calculateProfit(data),
    onSuccess: (res) => {
      setResult(res.profitAnalysis);
      setOutlook(res.futureOutlook || null);
      setErrorMsg('');
      queryClient.invalidateQueries({ queryKey: ['profit-history', selectedFarmId] });
    },
    onError: (err) => { setResult(null); setOutlook(null); setErrorMsg(err.message); },
  });

  const handleCalculate = (e) => {
    e.preventDefault();
    const sameAsCycle = activeCrop?.cropName && cropName.trim().toLowerCase() === activeCrop.cropName.toLowerCase();
    const payload = {
      farm_id: selectedFarmId || undefined,
      crop_cycle_id: sameAsCycle ? activeCrop.id : undefined,
      crop_name: cropName.trim() || undefined,
      area_acres: sameAsCycle ? activeCrop.areaAcres || undefined : undefined,
      yield_uncertainty_pct: Number(yieldUncertainty),
    };
    for (const [k, v] of Object.entries(form)) if (v !== '') payload[k] = Number(v);
    mutation.mutate(payload);
  };

  const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold';
  const label = 'block text-xs font-bold text-slate-700 uppercase mb-1';
  const rows = history.data?.profitHistory || history.data?.analyses || history.data?.history || [];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="page-hero">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Farm finance
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">Profit & Break-even</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Enter your costs, expected yield and selling price to see your profit. AgriVision also checks the next 14 days of
          mandi prices to show your chance of profit or loss and the best day to sell.
          {selectedFarmId ? ' Results are saved to the selected farm.' : ' No farm selected, so nothing is saved.'}
        </p>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6">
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
              <label className={label}>Crop you will sell</label>
              <input type="text" list="profit-crops" value={cropName} placeholder="e.g. Tomato"
                onChange={(e) => setCropName(e.target.value)} className={input} />
              <datalist id="profit-crops">{CROPS.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <div>
              <label className={label}>How sure is your yield? (± {yieldUncertainty}%)</label>
              <input type="range" min="0" max="40" step="5" value={yieldUncertainty}
                onChange={(e) => setYieldUncertainty(e.target.value)} className="w-full accent-emerald-700 mt-2" />
              <p className="text-[10px] text-slate-500">0% = certain. 15% suits most field crops; raise it for pest, weather or water risk.</p>
            </div>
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

      {result && outlook && <FutureOutlook outlook={outlook} yourPrice={result.market_price_per_kg} />}

      {selectedFarmId && rows.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-5 overflow-x-auto">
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

/** Future profit & loss from the live 14-day price outlook (Monte Carlo simulation on the server). */
function FutureOutlook({ outlook, yourPrice }) {
  if (!outlook.available) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-5 text-xs text-slate-600 flex items-start gap-3">
        <CalendarClock className="w-5 h-5 text-slate-400 shrink-0" />
        <div>
          <div className="font-bold text-slate-800 mb-0.5">Future profit outlook unavailable</div>
          {outlook.reason}
          {outlook.preparing && ' Calculate again in about a minute.'}
        </div>
      </div>
    );
  }

  const today = outlook.sell_today;
  const best = outlook.best_day;
  const chart = outlook.by_day.map((d) => ({
    date: d.date?.slice(5),
    expected: d.expected_profit,
    band: [d.profit_p10, d.profit_p90],
    loss: d.loss_probability_pct,
    price: d.market_price_per_kg,
  }));
  const lossColor = (p) => (p >= 30 ? 'text-rose-700' : p >= 10 ? 'text-amber-700' : 'text-emerald-700');
  const priceGap = yourPrice && today.market_price_per_kg ? yourPrice - today.market_price_per_kg : null;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-black text-slate-900">Future profit & loss outlook: {outlook.commodity}</h2>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Live mandi prices ({outlook.price_scope}, {outlook.price_data_days} days of data) · market trend: <b>{outlook.market_trend}</b>
          </p>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
          {outlook.assumptions.simulations_per_day.toLocaleString('en-IN')} simulated futures per day
        </span>
      </div>

      <div className={`p-3.5 rounded-xl border text-xs leading-relaxed ${best.day === 0 && today.expected_profit >= 0 ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950' : today.expected_profit < 0 ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-amber-50/70 border-amber-200 text-amber-950'}`}>
        <b>What this means:</b> {outlook.advice}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">If you sell today</div>
          <div className={`text-xl font-black mt-1 ${today.expected_profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{inr(today.expected_profit)}</div>
          <div className="text-[11px] text-slate-500">likely {inrShort(today.profit_p10)} to {inrShort(today.profit_p90)}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Best selling day</div>
          <div className="text-xl font-black mt-1 text-slate-900">{best.day === 0 ? 'Today' : best.date}</div>
          <div className="text-[11px] text-slate-500">expected {inr(best.expected_profit)}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> Chance of loss</div>
          <div className={`text-xl font-black mt-1 ${lossColor(today.loss_probability_pct)}`}>{today.loss_probability_pct}%</div>
          <div className="text-[11px] text-slate-500">today · {chart[chart.length - 1].loss}% if sold on day 14</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Market vs break-even</div>
          <div className="text-xl font-black mt-1 text-slate-900">₹{today.market_price_per_kg}<span className="text-xs font-semibold text-slate-500">/kg</span></div>
          <div className="text-[11px] text-slate-500">break-even ₹{outlook.break_even_price_per_kg}/kg</div>
        </div>
      </div>

      <div>
        <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">Expected profit by selling day (shaded: likely range, 10th–90th percentile)</div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chart} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2ee" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={inrShort} width={56} />
              <Tooltip
                formatter={(v, name) => (name === 'band'
                  ? [`${inr(v[0])} to ${inr(v[1])}`, 'Likely range']
                  : [inr(v), 'Expected profit'])}
                labelFormatter={(l, p) => {
                  const d = p?.[0]?.payload;
                  return d ? `${l} · market ₹${d.price}/kg · chance of loss ${d.loss}%` : l;
                }}
                contentStyle={{ borderRadius: 12, fontSize: 12, borderColor: '#e2e8f0' }}
              />
              <ReferenceLine y={0} stroke="#e11d48" strokeDasharray="4 4" label={{ value: 'Break-even (₹0 profit)', fill: '#e11d48', fontSize: 10, position: 'insideBottomRight' }} />
              <Area isAnimationActive={false} type="monotone" dataKey="band" stroke="none" fill="#d7ead9" fillOpacity={0.9} name="band" />
              <Line isAnimationActive={false} type="monotone" dataKey="expected" stroke="#1d5c3f" strokeWidth={2.5} dot={{ r: 2 }} name="expected" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="text-[11px] text-slate-500 space-y-1 border-t border-slate-100 pt-3">
        {priceGap != null && Math.abs(priceGap) >= 0.5 && (
          <p>
            The price you entered (₹{yourPrice}/kg) is {priceGap > 0 ? 'above' : 'below'} today's market median (₹{today.market_price_per_kg}/kg) by ₹{Math.abs(priceGap).toFixed(2)}/kg; the outlook uses market prices.
          </p>
        )}
        <TechOnly>
          <p><b>Method:</b> {outlook.method} Yield uncertainty used: ±{outlook.assumptions.yield_uncertainty_pct}%.</p>
        </TechOnly>
        <ul className="list-disc pl-4">
          {outlook.limits.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>
    </div>
  );
}
