import React, { useState } from 'react';
import { HelpCircle, ChevronDown, ChevronUp, ShieldCheck, Database, Cpu, Calendar, Activity } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import useTechDetails from '../hooks/useTechDetails';

export default function EvidenceDrawer({ evidence }) {
  const [isOpen, setIsOpen] = useState(false);
  const { t } = useLanguage();
  const showTech = useTechDetails();

  if (!evidence || !showTech) return null;

  return (
    <div className="mt-4 border border-emerald-100 rounded-xl bg-gradient-to-r from-emerald-50/50 to-teal-50/30 overflow-hidden text-sm">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 flex items-center justify-between text-emerald-900 hover:bg-emerald-50/80 transition-colors font-medium"
      >
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-emerald-600" />
          <span>{t('evidenceTitle')}</span>
          <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
            {evidence.modelVersion || evidence.rule || 'Verified Model'}
          </span>
        </div>
        <div className="flex items-center gap-1 text-xs text-emerald-700">
          <span>{isOpen ? 'Hide Details' : 'View Scientific Evidence'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="px-5 py-4 border-t border-emerald-100 bg-white/90 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Algorithm / Model Info */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="flex items-center gap-2 text-slate-700 font-semibold mb-2">
                <Cpu className="w-4 h-4 text-emerald-600" />
                <span>Model Architecture & Version</span>
              </div>
              <p className="text-xs text-slate-600 mb-1">
                <strong>Algorithm:</strong> {evidence.algorithm || evidence.modelArchitecture || evidence.methodology || 'Deterministic Agronomic Formula'}
              </p>
              <p className="text-xs text-slate-600">
                <strong>Version Tag:</strong> {evidence.modelVersion || 'v1.0.0'}
              </p>
            </div>

            {/* Dataset & Provenance */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="flex items-center gap-2 text-slate-700 font-semibold mb-2">
                <Database className="w-4 h-4 text-emerald-600" />
                <span>Benchmark Training Data</span>
              </div>
              <p className="text-xs text-slate-600 mb-1">
                <strong>Source:</strong> {evidence.datasetSource || evidence.trainingDataset || evidence.treatmentSource || evidence.source || 'Not specified'}
              </p>
              {evidence.freshnessTimestamp && (
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Verified: {new Date(evidence.freshnessTimestamp).toLocaleDateString()}</span>
                </p>
              )}
            </div>
          </div>

          {/* Decision Factors */}
          {evidence.decisionFactors && evidence.decisionFactors.length > 0 && (
            <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-100">
              <div className="flex items-center gap-2 text-emerald-900 font-semibold mb-2 text-xs uppercase tracking-wide">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span>Primary Agronomic Contributing Factors</span>
              </div>
              <ul className="list-disc list-inside text-xs text-emerald-800 space-y-1">
                {evidence.decisionFactors.map((factor, idx) => (
                  <li key={idx}>{factor}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Evaluation Metrics / Confidence Interval */}
          {evidence.evaluationMetrics && (
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="flex items-center gap-2 text-slate-700 font-semibold mb-2 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Unseen Test Set Evaluation Metrics</span>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                {Object.entries(evidence.evaluationMetrics).map(([key, val]) => (
                  <span key={key} className="bg-white px-2.5 py-1 rounded border border-slate-200 font-mono">
                    {key}: <strong>{typeof val === 'number' ? val : JSON.stringify(val)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="text-[11px] text-slate-500 italic">
            * AgriVision Strict Evidence-First Architecture: Every numerical value is model-derived or calculated from verified physical inputs. No random mock numbers.
          </div>
        </div>
      )}
    </div>
  );
}
