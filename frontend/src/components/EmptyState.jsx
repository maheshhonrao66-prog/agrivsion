import React from 'react';
import { AlertCircle, PlusCircle, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function EmptyState({
  title = 'Information Required',
  description = 'Select an active farm or configure your field parameters to generate model-driven agronomic intelligence.',
  actionText = 'Go to My Farms',
  actionLink = '/farms',
  requiredFields = []
}) {
  return (
    <div className="p-8 text-center bg-white rounded-xl border border-slate-200/90 shadow-2xs max-w-lg mx-auto my-8">
      <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center mx-auto mb-4 border border-emerald-200">
        <AlertCircle className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-slate-900 mb-1.5">{title}</h3>
      <p className="text-xs text-slate-500 mb-5 leading-relaxed">{description}</p>

      {requiredFields && requiredFields.length > 0 && (
        <div className="mb-5 text-left bg-slate-50 p-3.5 rounded-lg border border-slate-200/70">
          <div className="text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Missing Mandatory Parameters:
          </div>
          <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
            {requiredFields.map((f, i) => (
              <li key={i} className="text-slate-800 font-medium">{f}</li>
            ))}
          </ul>
        </div>
      )}

      {actionLink && (
        <Link
          to={actionLink}
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 text-white rounded-lg font-bold text-xs hover:bg-emerald-800 transition shadow-2xs"
        >
          <span>{actionText}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}
