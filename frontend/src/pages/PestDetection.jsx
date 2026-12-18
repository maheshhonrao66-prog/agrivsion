import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bug, Camera, Phone, Info } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { aiService, systemService } from '../services/api';
import ImageUploader from '../components/ImageUploader';
import ErrorAlert from '../components/ErrorAlert';

const SCOUTING_STEPS = [
  'Walk the field in a W pattern and inspect 10–20 plants, including leaf undersides and growing tips.',
  'Note the insect (or damage), how many plants are affected, and the crop stage.',
  'Compare with your state agricultural university pest guide before deciding on any spray.',
  'Send clear close-up photos to your local Krishi Vigyan Kendra (KVK) for identification.',
];

/**
 * Pest identification. No trained pest model ships with AgriVision, so this page says so
 * plainly and offers scouting guidance. If a pest model is installed in the ML service,
 * the upload is enabled and its output is shown as returned.
 */
export default function PestDetection() {
  const { selectedFarmId, farmContext } = useFarm();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const health = useQuery({ queryKey: ['system-health'], queryFn: systemService.getHealth, staleTime: 60000 });
  const modelAvailable = health.data?.components?.mlModels?.pest_detector === true;

  const mutation = useMutation({
    mutationFn: (fd) => aiService.scanPest(fd),
    onSuccess: (res) => { setResult(res); setErrorMsg(''); },
    onError: (err) => { setResult(null); setErrorMsg(err.message); },
  });

  const run = () => {
    const fd = new FormData();
    fd.append('image', selectedFile);
    if (selectedFarmId) fd.append('farm_id', selectedFarmId);
    if (farmContext?.activeCrop?.id) fd.append('crop_cycle_id', farmContext.activeCrop.id);
    mutation.mutate(fd);
  };

  const detections = result?.detections || [];

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Crop health
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1 flex items-center gap-2">
          <Bug className="w-6 h-6 text-slate-500" /> Insect Pest Identification
        </h1>
      </div>

      {!modelAvailable && !health.isLoading && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <p>
              Automatic pest identification is <strong>not available</strong>: no trained pest-detection model is installed,
              so AgriVision will not guess an insect from a photo. Use the steps below, or ask the assistant about a pest by name.
            </p>
          </div>
        </div>
      )}

      {modelAvailable && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
          {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}
          <ImageUploader
            selectedFile={selectedFile}
            previewUrl={previewUrl}
            disabled={mutation.isPending}
            onFileSelect={(file) => { setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); setResult(null); setErrorMsg(''); }}
            onReset={() => { setSelectedFile(null); setPreviewUrl(''); setResult(null); setErrorMsg(''); }}
          />
          {selectedFile && !result && (
            <div className="flex justify-end">
              <button type="button" onClick={run} disabled={mutation.isPending}
                className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-2 disabled:opacity-50">
                <Camera className="w-4 h-4" /> {mutation.isPending ? 'Analysing...' : 'Analyse photo'}
              </button>
            </div>
          )}
          {result && (
            <div className="text-xs space-y-1.5">
              {detections.length === 0 && <div>No pests detected in this photo.</div>}
              {detections.map((d, i) => (
                <div key={i} className="flex justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span>{d.class_name || d.label}</span>
                  {d.confidence != null && <span className="font-mono">{Math.round(d.confidence * 100)}%</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-3">
        <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Field scouting checklist</h2>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700">
          {SCOUTING_STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <div className="flex items-center gap-2 text-xs text-slate-700 pt-2 border-t border-slate-100">
          <Phone className="w-4 h-4 text-emerald-700" />
          <span>Kisan Call Centre (free): <strong>1800-180-1551</strong></span>
        </div>
      </div>
    </div>
  );
}
