import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Leaf, Camera, Info } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { aiService } from '../services/api';
import ImageUploader from '../components/ImageUploader';
import MetricCard from '../components/MetricCard';
import DataSourcePanel from '../components/DataSourcePanel';
import ErrorAlert from '../components/ErrorAlert';

/**
 * Vegetation cover estimate. The ML service measures green cover with a colour index;
 * it cannot tell weeds from the crop, so no weed species or herbicide is suggested.
 */
export default function WeedDetection() {
  const { selectedFarmId, farmContext } = useFarm();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: (fd) => aiService.scanWeed(fd),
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

  const reset = () => {
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null); setPreviewUrl(''); setResult(null); setErrorMsg('');
  };

  const cells = Array.isArray(result?.grid_cells) ? result.grid_cells : [];
  const gridSize = cells.length ? Math.round(Math.sqrt(cells.length)) : 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="page-hero">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Crop health
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">Vegetation Cover Estimate</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Measures how much of a top-down field photo is green vegetation and how evenly it is spread. It does not identify weeds:
          crop and weeds are both green, so use it to compare patches or track cover over time.
        </p>
      </div>

      {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
        <ImageUploader
          enableCrop={false}
          supportedCrops={null}
          selectedFile={selectedFile}
          previewUrl={previewUrl}
          disabled={mutation.isPending}
          onFileSelect={(file) => { setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); setResult(null); setErrorMsg(''); }}
          onReset={reset}
        />
        {selectedFile && !result && (
          <div className="flex justify-end">
            <button type="button" onClick={run} disabled={mutation.isPending}
              className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-2 disabled:opacity-50">
              <Camera className="w-4 h-4" /> {mutation.isPending ? 'Analysing...' : 'Measure vegetation cover'}
            </button>
          </div>
        )}
      </div>

      {result?.vegetation_cover_pct != null && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard title="Green cover" value={`${result.vegetation_cover_pct}%`} subtitle="Share of the photo that is vegetation" icon={Leaf} status="neutral" />
            <MetricCard title="Bare soil / other" value={`${result.bare_soil_pct}%`} subtitle="Non-green pixels" icon={Leaf} status="neutral" />
            <MetricCard title="Uniformity" value={result.cover_uniformity != null ? result.cover_uniformity : '—'}
              subtitle="How evenly cover is spread across the grid" icon={Leaf} status="neutral" />
          </div>

          {gridSize > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-5">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">Cover by zone (%)</h2>
              <div className="grid gap-1 max-w-sm" style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}>
                {cells.map((c) => (
                  <div key={c.cell} title={c.cell}
                    className="aspect-square rounded flex items-center justify-center text-[10px] font-mono text-white"
                    style={{ backgroundColor: `rgba(4, 120, 87, ${0.15 + (c.vegetation_cover_pct / 100) * 0.85})` }}>
                    {Math.round(c.vegetation_cover_pct)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(result.general_guidance) && result.general_guidance.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-5">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">General weed management guidance</h2>
              <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                {result.general_guidance.map((g, i) => <li key={i}>{g}</li>)}
              </ul>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
            <span>{result.limitations}</span>
          </div>

          <DataSourcePanel title="Method" modelName="Colour-index segmentation" algorithm={result.method} version={result.modelVersion} />
        </div>
      )}
    </div>
  );
}
