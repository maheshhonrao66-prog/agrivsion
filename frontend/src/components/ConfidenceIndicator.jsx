import React from 'react';
import { ShieldCheck, AlertCircle, HelpCircle } from 'lucide-react';

/**
 * ConfidenceIndicator - Precision AI Confidence & Uncertainty Indicator
 * Renders calibrated probability bar with statistical confidence band.
 */
export default function ConfidenceIndicator({
  score, // 0.0 to 1.0 or 0 to 100
  label = 'Model Confidence',
  showBar = true,
  uncertaintyMargin,
  compact = false,
  className = '',
}) {
  if (score === null || score === undefined || isNaN(score)) {
    return (
      <div className={`text-xs text-slate-400 italic ${className}`}>
        Confidence not calibrated
      </div>
    );
  }

  // Normalize to 0-100 percentage
  const percentage = score <= 1.0 ? Math.round(score * 1000) / 10 : Math.round(score * 10) / 10;

  // Determine band
  let band = 'high';
  let badgeText = 'High Confidence';
  let barColor = 'bg-emerald-600';
  let badgeColor = 'text-emerald-800 bg-emerald-50 border-emerald-200';

  if (percentage < 65) {
    band = 'low';
    badgeText = 'Low Confidence (Verify Field)';
    barColor = 'bg-rose-500';
    badgeColor = 'text-rose-800 bg-rose-50 border-rose-200';
  } else if (percentage < 85) {
    band = 'moderate';
    badgeText = 'Moderate Confidence';
    barColor = 'bg-amber-500';
    badgeColor = 'text-amber-800 bg-amber-50 border-amber-200';
  }

  if (compact) {
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`}>
        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badgeColor}`}>
          {percentage}%
        </span>
        <span className="text-[11px] text-slate-500">{badgeText}</span>
      </div>
    );
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
          <span>{label}</span>
        </span>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-900">{percentage}%</span>
          {uncertaintyMargin && (
            <span className="text-slate-400 font-normal">±{uncertaintyMargin}%</span>
          )}
          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badgeColor}`}>
            {badgeText}
          </span>
        </div>
      </div>

      {showBar && (
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
          />
        </div>
      )}
    </div>
  );
}
