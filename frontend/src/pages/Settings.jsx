import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Settings as SettingsIcon, Globe, Bell, Ruler, 
  ShieldCheck, CheckCircle2, ChevronDown, ChevronUp, 
  User, Volume2, Save, Cpu, Sun, Moon, Laptop
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useFarm } from '../context/FarmContext';
import { useTheme } from '../context/ThemeContext';
import { aiService } from '../services/api';
import DataSourcePanel from '../components/DataSourcePanel';
import useTechDetails, { setTechDetails } from '../hooks/useTechDetails';
import LoadingSpinner from '../components/LoadingSpinner';

const PREFS_KEY = 'agrivision_prefs';

export default function Settings() {
  const { language, setLanguage, t } = useLanguage();
  const { user } = useAuth();
  const { farmContext, selectedFarm } = useFarm();
  const { theme, setTheme, isDark } = useTheme();

  const saved = (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch { return {}; } })();
  const [unitArea, setUnitArea] = useState(saved.unitArea ?? 'acre'); // acre, hectare, guntha
  const [unitWeight, setUnitWeight] = useState(saved.unitWeight ?? 'quintal'); // quintal, kg, ton
  const [voiceEnabled, setVoiceEnabled] = useState(saved.voiceEnabled ?? true);
  const [alertWeather, setAlertWeather] = useState(saved.alertWeather ?? true);
  const [alertPest, setAlertPest] = useState(saved.alertPest ?? true);
  const [alertIrrigation, setAlertIrrigation] = useState(saved.alertIrrigation ?? true);
  const [preferredMandi, setPreferredMandi] = useState(saved.preferredMandi ?? '');
  const [showModelRegistry, setShowModelRegistry] = useState(false);
  const showTech = useTechDetails();
  const [saveFeedback, setSaveFeedback] = useState(false);

  const { data: registryData, isLoading: isLoadingRegistry } = useQuery({
    queryKey: ['model-registry'],
    queryFn: () => aiService.getModelRegistry(),
  });

  const models = registryData?.models || [];

  const handleSave = (e) => {
    e.preventDefault();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ unitArea, unitWeight, voiceEnabled, alertWeather, alertPest, alertIrrigation, preferredMandi }));
    setSaveFeedback(true);
    setTimeout(() => setSaveFeedback(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="page-hero">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/50">
                System Configuration
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">Preferences</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
              Platform Settings & Regional Preferences
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Configure dark mode, multilingual dialect, agricultural units, voice synthesis, and review model governance.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Preferences</span>
          </button>
        </div>
      </div>

      {saveFeedback && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>Preferences saved on this device.</span>
        </div>
      )}

      {/* 1. Theme & Interface Mode */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 transition-colors">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <Sun className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>Interface Appearance & Theme Mode</span>
        </h2>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
            Color Scheme
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'light', label: 'Light Mode', sub: 'High-contrast clean sunlight theme for field use', icon: Sun },
              { id: 'dark', label: 'Dark Mode', sub: 'Low-light soothing palette for night planning & battery saving', icon: Moon },
              { id: 'system', label: 'System Default', sub: 'Matches your operating system preference automatically', icon: Laptop },
            ].map((th) => {
              const ThemeIcon = th.icon;
              const isSelected = theme === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setTheme(th.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    isSelected
                      ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/50 shadow-xs ring-1 ring-emerald-700/20 dark:ring-emerald-500/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ThemeIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{th.label}</span>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{th.sub}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Language & Dialect Settings */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 transition-colors">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>Multilingual Dialect & Audio Synthesis</span>
        </h2>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
            Selected Platform Language
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'en', label: 'English', sub: 'Standard Indian Agro-Economics' },
              { id: 'mr', label: 'मराठी', sub: 'महाराष्ट्र कृषी व बाजारभाव शब्दावली' },
              { id: 'hi', label: 'हिंदी', sub: 'उत्तर भारत कृषि शब्दावली' },
            ].map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => setLanguage(lang.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  language === lang.id
                    ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/50 shadow-xs ring-1 ring-emerald-700/20 dark:ring-emerald-500/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{lang.label}</span>
                  {language === lang.id && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{lang.sub}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Voice Synthesis (TTS Readout)</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Read AI answers aloud in the active regional dialect</div>
          </div>
          <input
            type="checkbox"
            checked={voiceEnabled}
            onChange={(e) => setVoiceEnabled(e.target.checked)}
            className="w-4 h-4 text-emerald-700 rounded border-slate-300 dark:border-slate-700 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* 3. Farming Measurement Units */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 transition-colors">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <Ruler className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>Farming Units & Measurements</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Field Area Unit
            </label>
            <select
              value={unitArea}
              onChange={(e) => setUnitArea(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-bold"
            >
              <option value="acre">Acres (एकड)</option>
              <option value="guntha">Guntha (गुंठा • 40 Guntha = 1 Acre)</option>
              <option value="hectare">Hectares (हेक्टर • 2.47 Acres)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Harvest Production & Yield Weight
            </label>
            <select
              value={unitWeight}
              onChange={(e) => setUnitWeight(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-bold"
            >
              <option value="quintal">Quintals (100 kg)</option>
              <option value="kg">Kilograms (kg)</option>
              <option value="ton">Metric Tonnes (1,000 kg)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Alerts & Mandi Preference */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 transition-colors">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>Surveillance & Outbreak Notification Alerts</span>
        </h2>

        <div className="space-y-2.5">
          <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Severe Weather & Rain Warning Alerts</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Alerts when precipitation exceeds 25 mm/day or heatwaves are detected</div>
            </div>
            <input
              type="checkbox"
              checked={alertWeather}
              onChange={(e) => setAlertWeather(e.target.checked)}
              className="w-4 h-4 text-emerald-700 rounded border-slate-300 dark:border-slate-700"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Regional Pest Outbreak Surveillance</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Automated warning when adjacent mandis or farms report Fall Armyworm or Leaf Curl</div>
            </div>
            <input
              type="checkbox"
              checked={alertPest}
              onChange={(e) => setAlertPest(e.target.checked)}
              className="w-4 h-4 text-emerald-700 rounded border-slate-300 dark:border-slate-700"
            />
          </label>
        </div>

        <div className="pt-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Default APMC Mandi Benchmark Market
          </label>
          <input
            type="text"
            value={preferredMandi}
            onChange={(e) => setPreferredMandi(e.target.value)}
            placeholder="e.g. your nearest APMC"
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-bold"
          />
        </div>
      </div>

      {/* 5. Technical details switch */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 transition-colors">
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <span>
            <span className="block text-sm font-bold text-slate-900 dark:text-white">Show technical details</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Shows model names, data sources and test scores on each page. Most farmers can leave this off.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={showTech}
            onChange={(e) => setTechDetails(e.target.checked)}
            className="mt-1 w-5 h-5 accent-emerald-700 shrink-0"
          />
        </label>
      </div>

      {/* 6. Model Registry (technical) */}
      {showTech && (
      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 transition-colors">
        <button
          type="button"
          onClick={() => setShowModelRegistry(!showModelRegistry)}
          className="w-full flex items-center justify-between text-left text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        >
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>Models and accuracy scores</span>
          </div>
          {showModelRegistry ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showModelRegistry && (
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700 space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active models running in production with independent test-split performance benchmarks:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {models.map((m) => {
                let metrics = {};
                try {
                  metrics = JSON.parse(m.evaluation_metrics_json || '{}');
                } catch {
                  metrics = {};
                }

                return (
                  <div key={m.id} className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">{m.model_name}</span>
                      <span className="text-[10px] font-mono text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded font-bold border border-emerald-200/50 dark:border-emerald-800/50">
                        v{m.version_tag}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      <strong>Algorithm:</strong> {m.algorithm}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      <strong>Training Data:</strong> {m.dataset_source}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1 font-mono text-[10px]">
                      {Object.entries(metrics).map(([k, v]) => (
                        <span key={k} className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {k}: {typeof v === 'number' ? v : JSON.stringify(v)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
