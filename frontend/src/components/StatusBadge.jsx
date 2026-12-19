import React from 'react';

/**
 * StatusBadge - Enterprise precision agriculture status badge
 * Semantic status indicator for crop health, irrigation, weather, and AI confidence.
 * Supported variants: success | healthy | warning | monitor | danger | attention | info | neutral
 */
export default function StatusBadge({ 
  status = 'neutral', 
  label, 
  icon: Icon,
  size = 'md',
  dot = true,
  className = '' 
}) {
  const normalized = status.toLowerCase();

  const styles = {
    // Green - Healthy / Good / Success
    healthy: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60',
    success: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60',
    // Yellow/Amber - Monitor / Moderate / Caution
    monitor: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
    warning: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
    // Red - Critical / Action Required / Danger
    attention: 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    danger: 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    critical: 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    // Sky/Blue - Info / In Progress
    info: 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60',
    progress: 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60',
    // Slate/Neutral
    neutral: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  };

  const dotStyles = {
    healthy: 'bg-emerald-500',
    success: 'bg-emerald-500',
    monitor: 'bg-amber-500',
    warning: 'bg-amber-500',
    attention: 'bg-rose-500',
    danger: 'bg-rose-500',
    critical: 'bg-rose-500',
    info: 'bg-sky-500',
    progress: 'bg-sky-500',
    neutral: 'bg-slate-400',
  };

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-medium',
    lg: 'text-xs px-3 py-1.5 gap-2 font-semibold',
  };

  const badgeStyle = styles[normalized] || styles.neutral;
  const dotStyle = dotStyles[normalized] || dotStyles.neutral;
  const sizeStyle = sizeClasses[size] || sizeClasses.md;

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium transition-colors ${badgeStyle} ${sizeStyle} ${className}`}
    >
      {dot && !Icon && (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotStyle}`} />
      )}
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />}
      <span className="truncate">{label || status}</span>
    </span>
  );
}
