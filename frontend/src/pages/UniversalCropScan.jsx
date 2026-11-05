import React, { useState } from 'react';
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
import AnalysisProgress from '../components/AnalysisProgress';
import ConfidenceIndicator from '../components/ConfidenceIndicator';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';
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

  const mutation = useMutation({
    mutationFn: (formData) => aiService.universalScan(formData),
    onSuccess: (res) => {
      const scanData = res.scan || res;
      if (scanData && (scanData.status === 'success' || scanData.status === 'unsupported_input')) {
        setResult(scanData);
        if (scanData.status === 'unsupported_input') {
          setErrorMsg(scanData.message || 'Image unsuitable for agricultural computer vision.');
        } else {
          setErrorMsg('');
        }
      } else {
        setErrorMsg(res.error || 'Computer vision pipeline failed to process image.');
      }
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Crop vision microservice temporarily offline.');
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
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Computer Vision Diagnostic Workspace
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Multi-Task Deep Learning Suite (EfficientNet + YOLOv8 + ExG)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Unified Crop Health & Pest Diagnostic Scanner
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a field specimen for simultaneous leaf pathology classification, pest object detection, canopy coverage analysis, and actionable ICAR agronomic guidance.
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
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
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
        />

        {selectedFile && !result && !mutation.isPending && (
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleRunScan}
              className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              <span>Execute Diagnostic Scan</span>
            </button>
          </div>
        )}
      </div>

      {/* Analysis Progress */}
      {mutation.isPending && (
        <AnalysisProgress
          title="Executing Multi-Task Computer Vision Pipeline"
          currentStep={3}
          steps={[
            'Preprocessing RGB image tensor & verifying specimen quality',
            'Running PyTorch EfficientNet-B0 pathology classifier (38 classes)',
            'Executing YOLOv8 multi-scale insect pest detection & NMS',
            'Segmenting Excess Green (ExG) canopy weed coverage & synthesis',
          ]}
        />
      )}

      {/* Diagnostic Results Screen */}
      {result && result.status === 'success' && (
        <div className="space-y-6">
          {/* Partial Success Alert */}
          {result.partialSuccess && result.partialNotes && result.partialNotes.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
              <Info className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold block">Partial Multi-Model Diagnostic Note:</span>
                <p className="text-amber-800">
                  Certain sub-analyses encountered domain constraints on this specific photo angle:
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                  {result.partialNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Top Primary Result Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xl font-bold">
                  {result.scanType === 'pest' ? '🐛' : result.scanType === 'weed' ? '🌿' : result.scanType === 'disease' ? '🩺' : '🌱'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Primary Field Diagnosis
                    </span>
                    <StatusBadge
                      status={result.statusBadge || (result.scanType === 'healthy' ? 'healthy' : 'attention')}
                      label={result.severity || 'Diagnosis Complete'}
                      size="sm"
                    />
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {result.title || 'Crop Foliage Analysis'}
                  </h3>
                </div>
              </div>

              {/* Confidence Score Bar */}
              {result.confidencePct !== undefined && result.confidencePct !== null && <div className="w-full sm:w-48">
                <ConfidenceIndicator
                  score={result.confidencePct / 100}
                  label="Diagnostic Certainty"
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
                <strong className="text-slate-900 font-bold block mb-1">Agronomic Summary:</strong>
                {result.plainExplanation}
              </div>
            )}

            {/* Multi-Model Sub-Analyses Status Grid */}
            {subAnalyses && (
              <div className="pt-2 space-y-2">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Individual Computer Vision Sub-Analyses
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
                    <div className="text-[10px] text-slate-400 font-mono">
                      Timestamp: {new Date(subAnalyses.disease?.timestamp || Date.now()).toLocaleTimeString()}
                    </div>
                  </div>

                  {/* Pest Sub-Analysis */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Bug className="w-3.5 h-3.5 text-amber-600" />
                        <span>Pest Localization</span>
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
                        <span>Color-Index Signal</span>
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
          {result.recommendedAction && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Integrated Crop Protection Protocol (ICAR Aligned)</span>
                </h3>
                {result.recommendedAction.safetyPeriodDays > 0 && (
                  <span className="text-xs font-semibold text-rose-800 bg-rose-50 px-2.5 py-1 rounded-md border border-rose-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Withholding Period: {result.recommendedAction.safetyPeriodDays} Days Before Harvest</span>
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
            title="Computer Vision Model Architecture & Provenance"
            modelName={result.evidence?.modelArchitecture || 'AgriVision AI Multi-Task Vision Architecture'}
            algorithm={result.evidence?.algorithm || 'PyTorch EfficientNet-B0 + Spatial YOLO CNN + ExG Multi-Spectral Canopy Segmenter'}
            version={result.evidence?.modelVersion || '3.0.0'}
            datasetSource={result.evidence?.datasetSource || 'PlantVillage (87k images) + Pest CV (12 classes) + Soybean Weed Benchmark'}
            agronomicSource={result.evidence?.treatmentSource || 'ICAR Integrated Pest & Weed Management Directives'}
          />
        </div>
      )}
    </div>
  );
}
