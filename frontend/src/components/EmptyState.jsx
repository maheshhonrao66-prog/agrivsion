import React from 'react';
import { Sprout, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function EmptyState({
  title = 'Information required',
  description = 'Select an active farm or fill in your field details to get recommendations based on your own data.',
  actionText = 'Go to My Farms',
  actionLink = '/farms',
  requiredFields = [],
  icon: Icon = Sprout,
}) {
  return (
    <div className="surface relative overflow-hidden p-8 sm:p-10 text-center max-w-lg mx-auto my-8 animate-fade-up">
      <div
        className="absolute inset-x-0 top-0 h-28 pointer-events-none"
        style={{ background: 'radial-gradient(60% 100% at 50% 0%, rgba(142,193,163,0.25) 0%, transparent 100%)' }}
      />
      <div className="relative">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-forest-50 to-sage-100 dark:from-forest-900/60 dark:to-forest-950 text-forest-700 dark:text-forest-300 flex items-center justify-center mx-auto mb-4 ring-1 ring-forest-200/70 dark:ring-forest-800">
          <Icon className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">{title}</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed max-w-sm mx-auto">{description}</p>

        {requiredFields && requiredFields.length > 0 && (
          <div className="mb-6 text-left bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/70 dark:border-slate-700">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              Still needed
            </div>
            <ul className="space-y-1.5">
              {requiredFields.map((f, i) => (
                <li key={i} className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-forest-500 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {actionLink && (
          <Link to={actionLink} className="btn-primary">
            <span>{actionText}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
