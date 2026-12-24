import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  Camera, ShieldCheck, CheckCircle2, AlertTriangle, 
  AlertCircle, RefreshCw, X, ChevronRight, BookOpen, 
  Bug, Leaf, HeartPulse, Sparkles, Clock, Sprout, Info
} from 'lucide-react';
import { Link } from 'react-router-dom';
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
import BoundingBoxOverlay from '../components/BoundingBoxOverlay';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';

export default function UniversalCropScan() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [crop, setCrop] = useState(() => matchModelCrop(farmContext?.activeCrop?.cropName) || 'any');
  useEffect(() => {
    const m = matchModelCrop(farmContext?.activeCrop?.cropName);
    if (m) setCrop(m);
  }, [farmContext?.activeCrop?.cropName]);

  const mutation = useMutation({
    mutationFn: (formData) => aiService.universalScan(formData),
    onSuccess: (res) => { setResult(res); setErrorMsg(''); },
    onError: (err) => {
      // 422 responses still carry a structured explanation (low confidence, not a leaf).
      if (err.data?.subAnalyses) { setResult(err.data); setErrorMsg(''); }
      else { setResult(null); setErrorMsg(err.message); }
    },
  });

  const handleRunScan = (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please select or capture a crop photo first.');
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
    setErrorMsg('');
  };

  const subAnalyses = result?.subAnalyses;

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
                <span className="text-xs text-slate-500 font-mono">Leaf classifier + pest classifier + vegetation cover</span>
              </TechOnly>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Crop Photo Check
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              One photo checks for leaf disease, insect pests and how green your field is.
            </p>
          </div>

          {/* Specialized Model Direct Links */}
          <div className="flex items-center gap-2 text-xs shrink-0">
            <Link
              to="/crop-health/disease"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium"
            >
              Disease Only
            </Link>
            <Link
              to="/crop-health/pest"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium"
            >
              Pest Only
            </Link>
            <Link
              to="/crop-health/weed"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium"
            >
              Weed Only
            </Link>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Image Upload / Capture Panel */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
        <ImageUploader
          cropHint="leaf or insect"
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

        <CropPicker value={crop} onChange={(c) => { setCrop(c); setResult(null); }} disabled={mutation.isPending} />

        {selectedFile && !result && !mutation.isPending && (
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleRunScan}
              className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              <span>Check photo</span>
            </button>
          </div>
        )}
      </div>

      {/* Analysis Progress */}
      {mutation.isPending && (
        <AnalysisProgress
          title="Analysing photo"
          currentStep={2}
          steps={[
            'Checking image quality',
            'Checking the leaf for disease',
            'Estimating green vegetation cover',
          ]}
        />
      )}

      {result && result.status !== 'success' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3 text-xs text-amber-950">
          <div className="font-bold text-sm">{result.title}</div>
          <p>{result.message}</p>
          {Array.isArray(result.topCandidates) && result.topCandidates.length > 0 && (
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 mb-1">Closest matches (not a diagnosis)</div>
              <ul className="space-y-1">
                {result.topCandidates.map((c) => (
                  <li key={c.class_name} className="flex justify-between bg-white/70 border border-amber-100 rounded px-3 py-1.5">
                    <span>{c.common_name}</span><span className="font-mono">{Math.round(c.probability * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.vegetationCover && (
            <p>Green vegetation cover: <strong>{result.vegetationCover.vegetation_cover_pct}%</strong> (cannot tell weeds from crop).</p>
          )}
          {Array.isArray(result.guidelines) && (
            <ul className="list-disc pl-5 space-y-0.5">
              {result.guidelines.map((g) => <li key={g}>{g}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* Diagnostic Results Screen */}
      {result && result.status === 'success' && (
        <div className="space-y-6">
          {/* Partial Success Alert */}
          {result.partialSuccess && result.partialNotes && result.partialNotes.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
              <Info className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold block">Not everything could be checked:</span>
                <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                  {result.partialNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Top Primary Result Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xl font-bold">
                  {result.scanType === 'pest' ? '🐛' : result.scanType === 'weed' ? '🌿' : result.scanType === 'disease' ? '🩺' : '🌱'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Leaf check
                    </span>
                    <StatusBadge
                      status={result.statusBadge || (result.scanType === 'healthy' ? 'healthy' : 'attention')}
                      label={result.severity || 'Result'}
                      size="sm"
                    />
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {result.title}
                  </h3>
                </div>
              </div>

              {/* Confidence Score Bar */}
              {result.confidencePct !== undefined && result.confidencePct !== null && <div className="w-full sm:w-48">
                <ConfidenceIndicator
                  score={result.confidencePct / 100}
                  label="How sure"
                />
              </div>}
            </div>

            {/* Specimen with Bounding Boxes (if present) */}
            {previewUrl && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex justify-center">
                <BoundingBoxOverlay
                  imageUrl={previewUrl}
                  boxes={result.detections || []}
                />
              </div>
            )}

            {/* Plain-Language Explanation */}
            {result.plainExplanation && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900 font-bold block mb-1">Summary:</strong>
                {result.plainExplanation}
              </div>
            )}

            {/* Multi-Model Sub-Analyses Status Grid */}
            {subAnalyses && (
              <div className="pt-2 space-y-2">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Individual checks
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Disease Sub-Analysis */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <HeartPulse className="w-3.5 h-3.5 text-rose-600" />
                        <span>Foliage Pathology</span>
                      </span>
                      <StatusBadge
                        status={subAnalyses.disease?.status === 'success' ? 'healthy' : 'monitor'}
                        label={subAnalyses.disease?.operationalState || subAnalyses.disease?.status}
                        size="sm"
                      />
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      {subAnalyses.disease?.message}
                    </p>
                    {subAnalyses.disease?.data?.crop_hint?.note && (
                      <p className="text-[11px] text-amber-800">{subAnalyses.disease.data.crop_hint.note}</p>
                    )}
                    <div className="text-[10px] text-slate-400 font-mono">
                      Timestamp: {new Date(subAnalyses.disease?.timestamp || Date.now()).toLocaleTimeString()}
                    </div>
                  </div>

                  {/* Pest Sub-Analysis */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Bug className="w-3.5 h-3.5 text-amber-600" />
                        <span>Insect pest identification</span>
                      </span>
                      <StatusBadge
                        status={subAnalyses.pest?.status === 'success' ? 'healthy' : 'monitor'}
                        label={subAnalyses.pest?.operationalState || subAnalyses.pest?.status}
                        size="sm"
                      />
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      {subAnalyses.pest?.message}
                    </p>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Timestamp: {new Date(subAnalyses.pest?.timestamp || Date.now()).toLocaleTimeString()}
                    </div>
                  </div>

                  {/* Weed Sub-Analysis */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Green cover</span>
                      </span>
                      <StatusBadge
                        status={subAnalyses.weed?.status === 'success' ? 'healthy' : 'monitor'}
                        label={subAnalyses.weed?.operationalState || subAnalyses.weed?.status}
                        size="sm"
                      />
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      {subAnalyses.weed?.message}
                    </p>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Timestamp: {new Date(subAnalyses.weed?.timestamp || Date.now()).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Actionable Treatment Protocol (Cultural, Biological, Chemical) */}
          {result.recommendedAction && (result.hasDisease || result.hasPests) && ((result.recommendedAction.cultural || []).length + (result.recommendedAction.biological || []).length + (result.recommendedAction.chemical || []).length) > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Management options</span>
                </h3>
                {result.recommendedAction.safetyNote && (
                  <span className="text-xs font-semibold text-rose-800 bg-rose-50 px-2.5 py-1 rounded-md border border-rose-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{result.recommendedAction.safetyNote}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* Cultural Practices */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Leaf className="w-3.5 h-3.5 text-slate-600" />
                    <span>1. Cultural & Sanitation</span>
                  </div>
                  <ul className="space-y-1.5 text-slate-700 list-disc list-inside">
                    {(result.recommendedAction.cultural || []).map((action, idx) => (
                      <li key={idx} className="leading-relaxed">{action}</li>
                    ))}
                  </ul>
                </div>

                {/* Biological Controls */}
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                    <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                    <span>2. Biological & Organic Control</span>
                  </div>
                  <ul className="space-y-1.5 text-emerald-950 list-disc list-inside">
                    {(result.recommendedAction.biological || []).map((action, idx) => (
                      <li key={idx} className="leading-relaxed">{action}</li>
                    ))}
                  </ul>
                </div>

                {/* Chemical Interventions */}
                <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                    <span>3. Targeted Chemical Action</span>
                  </div>
                  <ul className="space-y-1.5 text-amber-950 list-disc list-inside">
                    {(result.recommendedAction.chemical || []).map((action, idx) => (
                      <li key={idx} className="leading-relaxed">{action}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Model & Scientific Data Provenance Panel */}
          <DataSourcePanel
            title="Model and limits"
            modelName={result.evidence?.modelArchitecture || 'EfficientNet-B0 leaf classifier'}
            version={result.evidence?.modelVersion}
            datasetSource="PlantVillage leaf images (38 classes, lab conditions)"
            metrics={result.evidence?.modelTestAccuracy != null ? { 'test accuracy (PlantVillage split)': result.evidence.modelTestAccuracy } : undefined}
          />
        </div>
      )}
    </div>
  );
}
