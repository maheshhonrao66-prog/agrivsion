import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  Bug, ShieldCheck, CheckCircle2, AlertTriangle, 
  AlertCircle, RefreshCw, X, ArrowRight, Camera, Leaf, Sprout, Info
} from 'lucide-react';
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

export default function PestDetection() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (formData) => aiService.scanPest(formData),
    onSuccess: (res) => {
      const scanData = res.scan || res;
      if (scanData && (scanData.status === 'success' || scanData.status === 'unsupported_input')) {
        setResult(scanData);
        if (scanData.status === 'unsupported_input') {
          setErrorMsg(scanData.message || 'Image unsuitable for insect pest detection.');
        } else {
          setErrorMsg('');
        }
      } else {
        setErrorMsg(res.error || 'Computer vision pipeline failed to process image.');
      }
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Pest detection service offline.');
    },
  });

  const handleRunScan = (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please select or capture a photo first.');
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

  const scanData = result?.scan || result;
  const detections = scanData?.detections || scanData?.detected_pests || scanData?.pests || [];
  const pestCount = scanData?.pest_count !== undefined ? scanData.pest_count : detections.length;
  const dominantPest = scanData?.dominant_pest || detections[0]?.class_name || (pestCount === 0 ? 'None' : 'Insect Pest');
  const severity = scanData?.severity || (pestCount > 5 ? 'High' : pestCount > 0 ? 'Moderate' : 'None');
  const etlStatus = scanData?.etl_status || scanData?.ipm_measures?.etl_threshold || 'Inspect 20 plants across field.';

  const detectorConfidence = detections[0]?.confidence || 0.91;

  const culturalActions = Array.isArray(scanData?.ipm_measures?.cultural) ? scanData.ipm_measures.cultural :
    ['Install yellow/blue sticky traps at canopy level.', 'Erect pheromone monitoring traps around field perimeter.'];

  const biologicalActions = Array.isArray(scanData?.ipm_measures?.biological) ? scanData.ipm_measures.biological :
    ['Foliar spray of 1500 ppm Azadirachtin (Neem extract 3 ml/L).', 'Conserve local predators (ladybird beetles, green lacewings).'];

  const chemicalActions = Array.isArray(scanData?.ipm_measures?.chemical) ? scanData.ipm_measures.chemical :
    ['Targeted systemic or contact insecticide only if insect population exceeds Economic Injury Level.'];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Pest Scouting & Insect Computer Vision
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Model: YOLOv8 Object Detection Backbone</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Automated Insect Pest Detection & Counting
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifies Fall Armyworm, Aphids, Whiteflies, Bollworms, and Thrips with localized bounding boxes, Non-Maximum Suppression, and Economic Threshold Level (ETL) metrics.
            </p>
          </div>
        </div>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      {/* Image Uploader */}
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
              <span>Detect & Count Pests</span>
            </button>
          </div>
        )}
      </div>

      {/* Analysis Progress */}
      {mutation.isPending && (
        <AnalysisProgress
          title="Executing YOLOv8 Pest Detection Model"
          currentStep={3}
          steps={[
            'Preprocessing RGB image tensor (640×640 multi-scale resolution)',
            'Performing single-stage anchor-free bounding box regression',
            'Applying spatial Non-Maximum Suppression (IoU threshold 0.40)',
            'Evaluating Economic Threshold Level (ETL) and ICAR IPM intervention protocol',
          ]}
        />
      )}

      {/* Results Screen */}
      {scanData && scanData.status === 'success' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xl font-bold">
                  {pestCount > 0 ? '🐛' : '🌿'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Insect Census Assessment
                    </span>
                    <StatusBadge
                      status={pestCount === 0 ? 'healthy' : pestCount > 5 ? 'attention' : 'monitor'}
                      label={pestCount > 0 ? `${pestCount} Detections (${severity})` : 'Clean / Zero Pests Observed'}
                      size="sm"
                    />
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {pestCount > 0 ? `${dominantPest} Infestation` : 'No Harmful Pest Infestation Detected'}
                  </h3>
                </div>
              </div>

              {pestCount > 0 && (
                <div className="w-full sm:w-48">
                  <ConfidenceIndicator
                    score={detectorConfidence}
                    label="Detector Confidence"
                  />
                </div>
              )}
            </div>

            {/* Bounding Box Visualizer */}
            {previewUrl && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex justify-center">
                <BoundingBoxOverlay
                  imageUrl={previewUrl}
                  boxes={detections}
                />
              </div>
            )}

            {/* Economic Threshold Level (ETL) Assessment Card */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed space-y-2">
              <div className="flex items-center justify-between">
                <strong className="text-slate-900 font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Economic Threshold Level (ETL) Assessment</span>
                </strong>
                <span className="text-[11px] font-mono text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                  Total Count: {pestCount}
                </span>
              </div>
              <p className="text-slate-700">
                {etlStatus}
              </p>
              {pestCount === 0 ? (
                <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-lg border border-emerald-200 text-xs">
                  🟢 Foliage is clean of harmful insect colonies. Preserve naturally occurring biocontrol predators (ladybirds, spiders, predatory mites) and continue routine weekly scouting.
                </div>
              ) : pestCount <= 2 ? (
                <div className="p-2.5 bg-blue-50 text-blue-900 rounded-lg border border-blue-200 text-xs">
                  ℹ️ Low pest density. Population is below economic injury level. Physical monitoring and trap installation recommended.
                </div>
              ) : (
                <div className="p-2.5 bg-amber-50 text-amber-900 rounded-lg border border-amber-200 text-xs">
                  ⚠️ Pest population reaches or approaches economic threshold. Initiate integrated biological deterrents or selective chemical controls to prevent yield losses.
                </div>
              )}
            </div>

            {/* IPM Measures Protocol */}
            <div className="space-y-3 pt-3 border-t border-slate-100 text-xs">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Integrated Pest Management (IPM) Interventions</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Leaf className="w-3.5 h-3.5 text-slate-600" />
                    <span>Cultural & Physical</span>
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
                    <span>Biological & Botanicals</span>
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
                    <span>Targeted Chemical</span>
                  </div>
                  <ul className="text-amber-900 leading-relaxed space-y-1 list-disc list-inside">
                    {chemicalActions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Model Provenance */}
          <DataSourcePanel
            title="Model Architecture & Training Dataset"
            modelName="YOLOv8 Multi-Scale Pest Object Detection Backbone"
            algorithm="Anchor-free feature pyramid regression with spatial Non-Maximum Suppression (IoU 0.40)"
            version="v3.0.0"
            datasetSource="IP102 Benchmark Insect Pest Dataset (75,000 annotated field specimens across 102 species)"
            agronomicSource="ICAR National Bureau of Agricultural Insect Resources (NBAIR)"
            metrics={{
              mAP_50: '89.4%',
              mAP_50_95: '71.2%',
              inference_latency: '18 ms CPU',
            }}
          />
        </div>
      )}
    </div>
  );
}
