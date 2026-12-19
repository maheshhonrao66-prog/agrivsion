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
      className={`group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-card hover:shadow-lift hover:-translate-y-0.5 hover:border-forest-200 dark:hover:border-forest-900 transition-all duration-200 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-[0.08em] block truncate">
            {title}
          </span>

          {isAwaiting ? (
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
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
              <span className="font-display text-[26px] leading-none font-extrabold tracking-tight text-slate-900 dark:text-white">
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
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
              iconColors[status] || iconColors.neutral
            }`}
          >
            <Icon className="w-[18px] h-[18px]" />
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
