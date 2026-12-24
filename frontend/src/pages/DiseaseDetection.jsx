import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  HeartPulse, ShieldCheck, CheckCircle2, AlertTriangle, 
  AlertCircle, RefreshCw, X, ArrowRight, Clock, Leaf, Sprout, Camera, Percent
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService } from '../services/api';
import ImageUploader from '../components/ImageUploader';
import CropPicker, { matchModelCrop } from '../components/CropPicker';
import AnalysisProgress from '../components/AnalysisProgress';
import ConfidenceIndicator from '../components/ConfidenceIndicator';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';
import { TechOnly } from '../hooks/useTechDetails';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';

export default function DiseaseDetection() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [lowConfidence, setLowConfidence] = useState(null);
  // Defaults to the farm's current crop when the model knows it; the farmer can change it.
  const [crop, setCrop] = useState(() => matchModelCrop(farmContext?.activeCrop?.cropName) || 'any');
  useEffect(() => {
    const m = matchModelCrop(farmContext?.activeCrop?.cropName);
    if (m) setCrop(m);
  }, [farmContext?.activeCrop?.cropName]);

  const mutation = useMutation({
    mutationFn: (formData) => aiService.scanDisease(formData),
    onSuccess: (res) => {
      setResult(res);
      setLowConfidence(null);
      setErrorMsg('');
    },
    onError: (err) => {
      setResult(null);
      if (err.analysisStatus === 'low_confidence' && Array.isArray(err.data?.top_candidates)) {
        setLowConfidence(err.data);
        setErrorMsg('');
      } else {
        setLowConfidence(null);
        setErrorMsg(err.message);
      }
    },
  });

  const handleRunScan = (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please select or capture a leaf photo first.');
      return;
    }

    const formData = new FormData();
    formData.append('image', selectedFile);
    formData.append('farm_id', selectedFarmId || '');
    formData.append('crop_name', crop || 'any');
    if (farmContext?.activeCrop) {
      formData.append('crop_cycle_id', farmContext.activeCrop.id);
    }

    mutation.mutate(formData);
  };

  const handleReset = () => {
    setSelectedFile(null);
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl('');
    setResult(null);
    setLowConfidence(null);
    setErrorMsg('');
  };

  const scanData = result;
  const isHealthy = Boolean(scanData?.is_healthy);
  const diseaseTitle = scanData?.common_name || (scanData?.detected_disease || '').replace(/___/g, ' - ').replace(/_/g, ' ');
  const confidenceScore = scanData?.confidence;
  const severityLevel = scanData?.severity_level || (isHealthy ? 'Healthy' : 'Not rated');
  const affectedArea = scanData?.affected_area_pct;
  const culturalActions = scanData?.cultural_controls || [];
  const biologicalActions = scanData?.biological_controls || [];
  const chemicalActions = scanData?.chemical_treatments || [];
  const ev = scanData?.evidence || {};

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="page-hero">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Crop health
              </span>
              <TechOnly>
                <span className="text-slate-300">•</span>
                <span className="text-xs text-slate-500 font-mono">EfficientNet leaf classifier · 54 classes, 18 crops · lab + field photos</span>
              </TechOnly>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Leaf Disease Check
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Take a clear close-up photo of one leaf and choose its crop. Works for tomato, potato, rice, wheat, cotton, chilli, maize, bell pepper, grape, apple, soybean, orange, peach, cherry, strawberry and squash.
            </p>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Image Uploader */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
        <ImageUploader
          selectedFile={selectedFile}
          previewUrl={previewUrl}
          disabled={mutation.isPending}
          onFileSelect={(file) => {
            setSelectedFile(file);
            setPreviewUrl(URL.createObjectURL(file));
            setResult(null);
            setErrorMsg('');
          }}
          onReset={handleReset}
          supportedCrops={null}
        />

        <CropPicker value={crop} onChange={(c) => { setCrop(c); setResult(null); setLowConfidence(null); }} disabled={mutation.isPending} />

        {selectedFile && !result && !mutation.isPending && (
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleRunScan}
              className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              <span>Check this leaf</span>
            </button>
          </div>
        )}
      </div>

      {/* Analysis Progress */}
      {mutation.isPending && (
        <AnalysisProgress
          title="Analysing leaf image"
          currentStep={2}
          steps={[
            'Checking the image is a usable leaf photo',
            'Identifying the disease',
            'Looking up management guidance for the result',
          ]}
        />
      )}

      {lowConfidence && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start gap-2 text-amber-900 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{lowConfidence.message}</span>
          </div>
          {lowConfidence.crop_hint?.note && (
            <div className="text-xs text-amber-900">{lowConfidence.crop_hint.note}</div>
          )}
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Closest matches (not a diagnosis)</div>
          <ul className="space-y-1.5">
            {lowConfidence.top_candidates.map((c) => (
              <li key={c.class_name} className="flex items-center justify-between gap-3 text-xs bg-white/70 rounded-lg border border-amber-100 px-3 py-2">
                <span className="text-slate-800">{c.common_name}</span>
                <span className="font-mono text-slate-600">{Math.round(c.probability * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Results Screen */}
      {scanData && scanData.status === 'success' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xl font-bold">
                  {isHealthy ? '🌿' : '🩺'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Pathology Diagnosis
                    </span>
                    <StatusBadge
                      status={isHealthy ? 'healthy' : (severityLevel === 'Severe' || severityLevel === 'Critical') ? 'attention' : 'monitor'}
                      label={severityLevel}
                      size="sm"
                    />
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {diseaseTitle}
                  </h3>
                </div>
              </div>

              {confidenceScore !== undefined && confidenceScore !== null && <div className="w-full sm:w-48">
                <ConfidenceIndicator
                  score={confidenceScore}
                  label="Model Confidence"
                />
              </div>}
            </div>

            {scanData.crop_hint?.note && (
              <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{scanData.crop_hint.note}</span>
              </div>
            )}

            {/* Specimen Preview and Diagnostics Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {previewUrl && (
                <div className="md:col-span-1 rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center max-h-56">
                  <img
                    src={previewUrl}
                    alt="Analyzed specimen"
                    className="max-h-56 w-auto object-contain"
                  />
                </div>
              )}

              <div className={`space-y-3 ${previewUrl ? 'md:col-span-2' : 'md:col-span-3'}`}>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-0.5">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Affected Canopy Area</span>
                    <div className="text-base font-extrabold text-slate-900">{affectedArea != null ? `${affectedArea}%` : '—'}</div>
                    <span className="text-[10px] text-slate-500">Rough colour-segmentation estimate</span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-0.5">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Severity</span>
                    <div className="text-base font-extrabold text-slate-900">{severityLevel}</div>
                    <span className="text-[10px] text-slate-500">Derived from the lesion-area estimate</span>
                  </div>
                </div>

                {scanData.symptoms && (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs text-slate-700 leading-relaxed">
                    <strong className="text-slate-900 font-bold block mb-0.5">Typical symptoms:</strong>
                    {Array.isArray(scanData.symptoms) ? scanData.symptoms.join('; ') : scanData.symptoms}
                  </div>
                )}
              </div>
            </div>

            {/* Treatment Protocol */}
            {!isHealthy && (culturalActions.length + biologicalActions.length + chemicalActions.length) > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-100 text-xs">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Management options{scanData.treatment_source ? ` (source: ${scanData.treatment_source})` : ''}. Check product labels and local recommendations before spraying.</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Leaf className="w-3.5 h-3.5 text-slate-600" />
                    <span>Cultural Practice</span>
                  </div>
                  <ul className="text-slate-600 leading-relaxed space-y-1 list-disc list-inside">
                    {culturalActions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-1.5">
                  <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Biological Control</span>
                  </div>
                  <ul className="text-emerald-900 leading-relaxed space-y-1 list-disc list-inside">
                    {biologicalActions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200 space-y-1.5">
                  <div className="font-bold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                    <span>Chemical Treatment</span>
                  </div>
                  <ul className="text-amber-900 leading-relaxed space-y-1 list-disc list-inside">
                    {chemicalActions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            )}
          </div>

          {/* Model Provenance */}
          <DataSourcePanel
            title="Model and limits"
            modelName={ev.modelArchitecture || 'EfficientNet classifier'}
            version={ev.modelVersion}
            datasetSource="PlantVillage lab photos, PlantDoc and other field photos, Indian crop datasets (54 classes)"
            metrics={ev.modelTestAccuracy != null ? {
              'test accuracy (PlantVillage lab photos)': ev.modelTestAccuracy,
              ...(ev.fieldTestAccuracy != null ? { 'field photos, all crops': ev.fieldTestAccuracy } : {}),
              ...(ev.fieldTestAccuracyCropKnown != null ? { 'field photos, crop chosen': ev.fieldTestAccuracyCropKnown } : {}),
            } : undefined}
            inputsUsed={ev.limitations ? { Limitations: Array.isArray(ev.limitations) ? ev.limitations.join(' ') : ev.limitations } : undefined}
          />
        </div>
      )}
    </div>
  );
}
