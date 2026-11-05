import React from 'react';
import { Loader2, CheckCircle2, ShieldCheck } from 'lucide-react';

/**
 * AnalysisProgress - Multi-stage ML Analysis Progress Indicator
 * Displays active pipeline stages with progress bar and technical status.
 */
export default function AnalysisProgress({
  title = 'Executing AI Analysis Pipeline...',
  currentStep = 1,
  steps = [
    'Validating input parameters & farm context',
    'Preprocessing agro-climatic & visual features',
    'Running calibrated inference model',
    'Formulating ICAR-verified agronomic recommendations',
  ],
  className = '',
}) {
  const total = steps.length;
  const progressPct = Math.round((currentStep / total) * 100);

  return (
    <div
      className={`p-6 bg-white rounded-xl border border-slate-200/80 shadow-sm max-w-lg mx-auto space-y-4 ${className}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          {progressPct}%
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-emerald-600 rounded-full transition-all duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Pipeline Stages */}
      <div className="space-y-2 pt-1 text-xs">
        {steps.map((step, idx) => {
          const stepNum = idx + 1;
          const isDone = stepNum < currentStep;
          const isCurrent = stepNum === currentStep;

          return (
            <div
              key={idx}
              className={`flex items-center gap-2.5 transition-colors ${
                isCurrent
                  ? 'text-emerald-950 font-semibold'
                  : isDone
                  ? 'text-slate-400 font-normal line-through'
                  : 'text-slate-400 font-normal'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : isCurrent ? (
                <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin shrink-0" />
              ) : (
                <span className="w-4 h-4 rounded-full border border-slate-200 text-[10px] flex items-center justify-center text-slate-400 shrink-0">
                  {stepNum}
                </span>
              )}
              <span className="truncate">{step}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
