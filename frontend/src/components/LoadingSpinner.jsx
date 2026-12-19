import React from 'react';
import { Sprout } from 'lucide-react';

export default function LoadingSpinner({ message = 'Running analysis on your data...' }) {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center animate-fade-in" role="status" aria-live="polite">
      <div className="relative w-14 h-14 mb-4">
        <div className="absolute inset-0 rounded-full border-[3px] border-forest-100 dark:border-forest-900" />
        <div className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-forest-600 dark:border-t-forest-400 animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center">
          <Sprout className="w-5 h-5 text-forest-600 dark:text-forest-400" />
        </div>
      </div>
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{message}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">This usually takes a few seconds.</p>
    </div>
  );
}
