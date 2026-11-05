import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorAlert({ title = 'Notice', message, onRetry }) {
  if (!message) return null;

  return (
    <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 flex items-start justify-between gap-3 text-sm my-4 shadow-2xs">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold text-amber-900 text-xs tracking-wide uppercase">{title}</div>
          <div className="text-xs text-amber-800 mt-0.5 leading-relaxed">{message}</div>
        </div>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-amber-200 text-amber-800 text-xs font-semibold rounded-lg hover:bg-amber-100/60 transition shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
