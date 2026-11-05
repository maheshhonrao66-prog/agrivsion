import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { 
  HeartPulse, ShieldCheck, CheckCircle2, AlertTriangle, 
  AlertCircle, RefreshCw, X, ArrowRight, Clock, Leaf, Sprout, Camera, Percent
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { aiService } from '../services/api';
import ImageUploader from '../components/ImageUploader';
import AnalysisProgress from '../components/AnalysisProgress';
import ConfidenceIndicator from '../components/ConfidenceIndicator';
import StatusBadge from '../components/StatusBadge';
import DataSourcePanel from '../components/DataSourcePanel';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';

export default function DiseaseDetection() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (formData) => aiService.scanDisease(formData),
    onSuccess: (res) => {
      const scanData = res.scan || res;
      if (scanData && (scanData.status === 'success' || scanData.status === 'low_confidence' || scanData.status === 'unsupported_input')) {
        setResult(scanData);
        if (scanData.status === 'low_confidence' || scanData.status === 'unsupported_input') {
          setErrorMsg(scanData.message || 'Image lacks sufficient leaf detail or contrast.');
        } else {
          setErrorMsg('');
        }
      } else {
        setErrorMsg(res.error || 'Computer vision pipeline failed to process image.');
      }
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Disease detection service offline.');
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
  const isHealthy = (scanData?.detected_disease || scanData?.predicted_disease || '')
    .toLowerCase()
    .includes('healthy');
  const diseaseTitle = scanData?.common_name || 
    (scanData?.detected_disease ? scanData.detected_disease.replace(/___/g, ' - ').replace(/_/g, ' ') : scanData?.predicted_disease) || 
    (isHealthy ? 'Healthy Leaf Foliage' : 'Identified Plant Pathogen');

  const confidenceScore = scanData?.confidence !== undefined ? scanData.confidence : scanData?.confidence_score;
  const severityLevel = scanData?.severity_level || scanData?.severity || (isHealthy ? 'Healthy' : 'Moderate');
  const affectedArea = scanData?.affected_area_pct !== undefined ? scanData.affected_area_pct : 0;

  const culturalActions = Array.isArray(scanData?.cultural_controls) ? scanData.cultural_controls : 
    (Array.isArray(scanData?.treatment_recommendations?.cultural) ? scanData.treatment_recommendations.cultural : 
      [scanData?.treatment_recommendations?.cultural || 'Prune affected lower canopy leaves to reduce humidity and secondary spore dispersal.']);

  const biologicalActions = Array.isArray(scanData?.biological_controls) ? scanData.biological_controls : 
    (Array.isArray(scanData?.treatment_recommendations?.biological) ? scanData.treatment_recommendations.biological : 
      [scanData?.treatment_recommendations?.biological || 'Foliar application of Trichoderma harzianum or Bacillus subtilis @ 5g/L.']);

  const chemicalActions = Array.isArray(scanData?.chemical_treatments) ? scanData.chemical_treatments : 
    (Array.isArray(scanData?.treatment_recommendations?.chemical) ? scanData.treatment_recommendations.chemical : 
      [scanData?.treatment_recommendations?.chemical || 'Apply Mancozeb 75% WP @ 2.5 g/L or Chlorothalonil 75% WP @ 2 g/L only if disease incidence > 10%.']);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Leaf Pathology Diagnostic Suite
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Model: PyTorch EfficientNet-B0 + ExG Necrotic Segmenter</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Crop Foliage Disease & Pathogen Detection
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifies fungal, bacterial, viral, and necrotic pathogens across calibrated crops using convolutional feature extraction and ExG pixel ratio measurement.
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
              <span>Analyze Leaf Pathology</span>
            </button>
          </div>
        )}
      </div>

      {/* Analysis Progress */}
      {mutation.isPending && (
        <AnalysisProgress
          title="Executing PyTorch EfficientNet-B0 Pathology Pipeline"
          currentStep={3}
          steps={[
            'Preprocessing RGB image tensor (224×224 ImageNet normalization)',
            'Segmenting necrotic-to-healthy leaf surface area via Excess Green index',
            'Forward pass through EfficientNet-B0 across 38 calibrated pathogen classes',
            'Retrieving ICAR-verified chemical, biological, and cultural treatments',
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
                    <div className="text-base font-extrabold text-slate-900">{affectedArea}%</div>
                    <span className="text-[10px] text-slate-500">ExG necrotic lesion ratio</span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-0.5">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Infection Stage</span>
                    <div className="text-base font-extrabold text-slate-900">{severityLevel}</div>
                    <span className="text-[10px] text-slate-500">Morphological severity rating</span>
                  </div>
                </div>

                {scanData.symptoms_observed && (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs text-slate-700 leading-relaxed">
                    <strong className="text-slate-900 font-bold block mb-0.5">Visual Pathological Features:</strong>
                    {scanData.symptoms_observed}
                  </div>
                )}
              </div>
            </div>

            {/* Treatment Protocol */}
            <div className="space-y-3 pt-3 border-t border-slate-100 text-xs">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>ICAR-Aligned Integrated Disease Management Protocol</span>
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
          </div>

          {/* Model Provenance */}
          <DataSourcePanel
            title="Model Architecture & Training Dataset"
            modelName="PyTorch EfficientNet-B0 Deep CNN"
            algorithm="Transfer Learning on ImageNet with Custom 38-Class Foliage Pathology Head + ExG Segmentation"
            version="v3.0.0"
            datasetSource="PlantVillage & ICAR Agricultural Pathology Benchmark (87,000 images, 38 plant pathology classes)"
            agronomicSource="ICAR Agronomic Plant Protection Manual & Directorate of Plant Protection, Quarantine & Storage"
          />
        </div>
      )}
    </div>
  );
}
