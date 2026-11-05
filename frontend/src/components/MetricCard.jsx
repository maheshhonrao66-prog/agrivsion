import React from 'react';
import { ArrowUpRight, ArrowDownRight, Minus, HelpCircle } from 'lucide-react';

/**
 * MetricCard - Executive KPI Card for Precision AgTech
 * Displays single key indicator with value, unit, trend pill, and contextual metadata.
 * Supports "Awaiting Analysis" state when real model inference is pending.
 */
export default function MetricCard({
  title,
  value,
  unit,
  subtitle,
  icon: Icon,
  trend,
  trendLabel,
  status = 'neutral',
  isAwaiting = false,
  awaitingText = 'Awaiting Analysis',
  onAction,
  actionText,
  className = '',
}) {
  const statusColors = {
    healthy: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
    warning: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',
    danger: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60',
    info: 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60',
    neutral: 'text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  };

  const iconColors = {
    healthy: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/60 border-emerald-100 dark:border-emerald-800/50',
    warning: 'text-amber-600 dark:text-amber-400 bg-amber-50/80 dark:bg-amber-950/60 border-amber-100 dark:border-amber-800/50',
    danger: 'text-rose-600 dark:text-rose-400 bg-rose-50/80 dark:bg-rose-950/60 border-rose-100 dark:border-rose-800/50',
    info: 'text-sky-600 dark:text-sky-400 bg-sky-50/80 dark:bg-sky-950/60 border-sky-100 dark:border-sky-800/50',
    neutral: 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  };

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-all ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
            {title}
          </span>

          {isAwaiting ? (
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded-md border border-slate-200/60 dark:border-slate-700/60">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 animate-pulse" />
                <span>{awaitingText}</span>
              </span>
              {onAction && actionText && (
                <button
                  type="button"
                  onClick={onAction}
                  className="mt-2 block text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline"
                >
                  {actionText} →
                </button>
              )}
            </div>
          ) : (
            <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {value ?? '—'}
              </span>
              {unit && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{unit}</span>
              )}
            </div>
          )}
        </div>

        {Icon && (
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              iconColors[status] || iconColors.neutral
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {/* Footer / Trend / Subtitle */}
      {!isAwaiting && (subtitle || trend !== undefined) && (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 gap-2">
          {subtitle && <span className="truncate">{subtitle}</span>}

          {trend !== undefined && (
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                trend > 0
                  ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                  : trend < 0
                  ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60'
                  : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {trend > 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : trend < 0 ? (
                <ArrowDownRight className="w-3 h-3" />
              ) : (
                <Minus className="w-3 h-3" />
              )}
              <span>{trendLabel || `${trend > 0 ? '+' : ''}${trend}%`}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
