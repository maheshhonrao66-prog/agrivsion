import React, { useState } from 'react';
import { Database, Cpu, BookOpen, ChevronDown, ChevronUp, ShieldCheck, CheckCircle2 } from 'lucide-react';
import useTechDetails from '../hooks/useTechDetails';

/**
 * DataSourcePanel - Model & Agronomic Data Provenance Panel
 * Gives enterprise customers, agronomists, and farmers complete transparency into
 * what input data, trained algorithm, dataset, and agricultural source generated the result.
 */
export default function DataSourcePanel({
  title = 'Model Architecture & Data Provenance',
  modelName,
  algorithm,
  version,
  datasetSource,
  datasetRecords,
  agronomicSource,
  inputsUsed,
  metrics,
  initiallyOpen = false,
  className = '',
}) {
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const showTech = useTechDetails();
  if (!showTech) return null;

  return (
    <div className={`bg-slate-50/70 border border-slate-200/80 rounded-xl overflow-hidden ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>{title}</span>
          <span className="text-[10px] font-normal text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
            Evidence and limits
          </span>
        </div>
        <div className="flex items-center gap-1 text-slate-400">
          <span className="text-[11px] font-normal">{isOpen ? 'Hide Details' : 'View Verification'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="p-4 pt-3 border-t border-slate-200/80 bg-white space-y-3.5 text-xs text-slate-600">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Algorithm & Model */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60 space-y-1">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-slate-600" />
                <span>Algorithm & Version</span>
              </div>
              <div className="font-semibold text-slate-900">
                {modelName || 'Model or rule engine'}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {algorithm || 'Calibrated ML Pipeline'} {version ? `• v${version}` : ''}
              </div>
            </div>

            {/* Dataset & Training */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60 space-y-1">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-slate-600" />
                <span>Dataset Provenance</span>
              </div>
              <div className="font-semibold text-slate-900">
                {datasetSource || 'Not documented in this application'}
              </div>
              {datasetRecords && (
                <div className="text-[11px] text-slate-500">
                  {datasetRecords} records
                </div>
              )}
            </div>
          </div>

          {/* Agronomic Reference */}
          {agronomicSource && (
            <div className="flex items-start gap-2 p-2.5 bg-emerald-50/50 rounded-lg border border-emerald-100 text-emerald-950">
              <BookOpen className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Agricultural Knowledge Authority:</span>{' '}
                <span>{agronomicSource}</span>
              </div>
            </div>
          )}

          {/* Evaluation Metrics */}
          {metrics && Object.keys(metrics).length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Evaluation metrics (method may vary)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(metrics).map(([key, val]) => (
                  <span
                    key={key}
                    className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px] font-mono border border-slate-200/60"
                  >
                    {key}: <strong>{typeof val === 'number' ? val : JSON.stringify(val)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Inputs Snapshot */}
          {inputsUsed && Object.keys(inputsUsed).length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Inputs Fed Into Inference Pipeline
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/60 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 font-mono">
                {Object.entries(inputsUsed).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-slate-400">{k}:</span>{' '}
                    <span className="text-slate-900 font-semibold">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
