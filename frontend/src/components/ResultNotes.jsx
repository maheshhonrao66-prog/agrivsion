import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';

/**
 * ResultNotes - shows warnings returned with a result and where each input came from
 * (entered by the farmer, farm records, live weather, ...).
 */
export default function ResultNotes({ warnings = [], sources = null, note = null }) {
  const list = (warnings || []).filter(Boolean);
  const sourceEntries = sources ? Object.entries(sources).filter(([, v]) => v) : [];
  if (!list.length && !sourceEntries.length && !note) return null;

  return (
    <div className="space-y-2">
      {list.map((w, i) => (
        <div key={i} className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{w}</span>
        </div>
      ))}
      {(sourceEntries.length > 0 || note) && (
        <div className="flex items-start gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
          <div className="space-y-0.5">
            {note && <div>{note}</div>}
            {sourceEntries.map(([k, v]) => (
              <div key={k}>
                <span className="font-semibold">{k.replace(/_/g, ' ')}:</span> {String(v)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
