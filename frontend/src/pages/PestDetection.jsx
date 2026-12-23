import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug, Camera, Phone, Info, AlertTriangle, CheckCircle2, Leaf, FlaskConical, ShieldAlert } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { aiService, systemService } from '../services/api';
import ImageUploader from '../components/ImageUploader';
import ErrorAlert from '../components/ErrorAlert';
import useTechDetails from '../hooks/useTechDetails';

const SCOUTING_STEPS = [
  'Walk the field in a W pattern and inspect 10–20 plants, including leaf undersides and growing tips.',
  'Note the insect (or damage), how many plants are affected, and the crop stage.',
  'Compare your counts with the economic threshold (ETL) before deciding on any spray.',
  'Send clear close-up photos or a sample to your local Krishi Vigyan Kendra (KVK) to confirm.',
];

const PHOTO_TIPS = [
  'Photograph the insect itself, close up, filling most of the frame.',
  'Use daylight; keep the phone steady so the insect is sharp.',
  'Turn leaves over: many pests (aphids, whitefly, mites) sit on the underside.',
];

const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);

function Candidates({ items }) {
  if (!items?.length) return null;
  return (
    <div className="space-y-1.5">
      {items.map((c) => (
        <div key={c.ip102_class || c.group} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <span>
            <span className="font-semibold text-slate-800">{c.species || c.group}</span>
            {c.species && <span className="text-slate-500"> · {c.group}</span>}
          </span>
          <span className="font-mono text-slate-600">{pct(c.probability)}</span>
        </div>
      ))}
    </div>
  );
}

function ModelNote({ metrics, limitations }) {
  const showTech = useTechDetails();
  if (!metrics || !showTech) return null;
  return (
    <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-3 space-y-1">
      <p>
        How reliable is this? On {metrics.test_images?.toLocaleString('en-IN') || 'held-out'} test photos the model gave an
        identification for {pct(metrics.coverage_at_threshold)} of them, and the pest group was correct in {pct(metrics.group_accuracy_when_answered)} of
        those. Exact species: {pct(metrics.species_top1_accuracy)} (in top 3: {pct(metrics.species_top3_accuracy)}).
      </p>
      {limitations && <p>{limitations}</p>}
    </div>
  );
}

/**
 * Insect pest identification: EfficientNet-B0 features + a classifier trained on IP102
 * (102 crop-pest species). Advice is given per management group, only when the model is
 * confident; it cannot count insects, so spray decisions stay with field scouting.
 */
export default function PestDetection() {
  const { selectedFarmId, farmContext } = useFarm();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [result, setResult] = useState(null);
  const [lowConfidence, setLowConfidence] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const queryClient = useQueryClient();
  const health = useQuery({ queryKey: ['system-health'], queryFn: systemService.getHealth, staleTime: 60000 });
  const history = useQuery({
    queryKey: ['pest-scans', selectedFarmId],
    queryFn: () => aiService.getPestScans(selectedFarmId),
    enabled: !!selectedFarmId,
  });
  const pastScans = history.data?.pestScans || [];
  const modelAvailable = health.data?.components?.mlModels?.pest_detector === true;

  const reset = () => { setResult(null); setLowConfidence(null); setErrorMsg(''); };

  const mutation = useMutation({
    mutationFn: (fd) => aiService.scanPest(fd),
    onSuccess: (res) => {
      reset();
      setResult(res);
      queryClient.invalidateQueries({ queryKey: ['pest-scans', selectedFarmId] });
    },
    onError: (err) => {
      reset();
      if (err.analysisStatus === 'low_confidence' || err.data?.status === 'low_confidence') {
        setLowConfidence(err.data || { message: err.message });
      } else {
        setErrorMsg(err.message);
      }
    },
  });

  const run = () => {
    const fd = new FormData();
    fd.append('image', selectedFile);
    if (selectedFarmId) fd.append('farm_id', selectedFarmId);
    if (farmContext?.activeCrop?.id) fd.append('crop_cycle_id', farmContext.activeCrop.id);
    mutation.mutate(fd);
  };

  const g = result?.guidance;

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <div className="page-hero">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          Crop health
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1 flex items-center gap-2">
          <Bug className="w-6 h-6 text-slate-500" /> Insect Pest Identification
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Take a clear close-up photo of one insect. AgriVision names the pest and tells you how to control it.
        </p>
      </div>

      {!modelAvailable && !health.isLoading && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-xs text-amber-950 flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <p>
            Pest identification is <strong>not available</strong> right now. Please try again later.
            Use the scouting steps below, or ask the assistant about a pest by name.
          </p>
        </div>
      )}

      {modelAvailable && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-4">
          {errorMsg && <ErrorAlert message={errorMsg} onRetry={() => setErrorMsg('')} />}
          <ImageUploader
            cropHint="insect"
            supportedCrops={null}
            selectedFile={selectedFile}
            previewUrl={previewUrl}
            disabled={mutation.isPending}
            onFileSelect={(file) => { setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); reset(); }}
            onReset={() => { setSelectedFile(null); setPreviewUrl(''); reset(); }}
          />
          {!selectedFile && (
            <ul className="text-[11px] text-slate-500 list-disc pl-5 space-y-0.5">
              {PHOTO_TIPS.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
          {selectedFile && !result && !lowConfidence && (
            <div className="flex justify-end">
              <button type="button" onClick={run} disabled={mutation.isPending}
                className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-2 disabled:opacity-50">
                <Camera className="w-4 h-4" /> {mutation.isPending ? 'Analysing...' : 'Identify pest'}
              </button>
            </div>
          )}

          {lowConfidence && (
            <div className="space-y-3 text-xs">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-2 text-amber-950">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p>{lowConfidence.message}</p>
              </div>
              {lowConfidence.top_candidates?.length > 0 && (
                <div>
                  <h3 className="font-bold text-slate-700 mb-1.5">Possible matches (not confirmed)</h3>
                  <Candidates items={lowConfidence.top_candidates} />
                </div>
              )}
              <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
                {(lowConfidence.guidance || PHOTO_TIPS).map((t) => <li key={t}>{t}</li>)}
              </ul>
              <ModelNote metrics={lowConfidence.model_metrics} />
            </div>
          )}

          {result && result.pest_detected === false && (
            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-start gap-2 text-slate-700">
                <Leaf className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <p>{result.message}</p>
              </div>
              <ModelNote metrics={result.model_metrics} />
            </div>
          )}

          {result && result.pest_detected === true && (
            <div className="space-y-4 text-xs">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span className="text-sm font-black">{result.pest_group}</span>
                  <span className="font-mono text-emerald-800">{pct(result.group_confidence)} confidence</span>
                </div>
                {result.likely_species && (
                  <p className="mt-1 text-emerald-900">Most likely species: <strong>{result.likely_species}</strong></p>
                )}
                {g?.scientific_name && <p className="mt-0.5 text-emerald-800/80 italic">{g.scientific_name}</p>}
              </div>

              {g && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="border border-slate-200 rounded-lg p-3">
                    <h3 className="font-bold text-slate-800 mb-1">Damage</h3>
                    <p className="text-slate-700">{g.damage_type}</p>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <h3 className="font-bold text-slate-800 mb-1">Economic threshold (ETL)</h3>
                    <p className="text-slate-700">{g.etl_threshold}</p>
                  </div>
                  <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-3">
                    <h3 className="font-bold text-emerald-900 mb-1 flex items-center gap-1"><Leaf className="w-3.5 h-3.5" /> Cultural & biological control (start here)</h3>
                    <p className="text-slate-700">{g.organic_treatment}</p>
                  </div>
                  <div className="border border-amber-200 bg-amber-50/40 rounded-lg p-3">
                    <h3 className="font-bold text-amber-900 mb-1 flex items-center gap-1"><FlaskConical className="w-3.5 h-3.5" /> Chemical (only above ETL)</h3>
                    <p className="text-slate-700">{g.chemical_treatment}</p>
                  </div>
                </div>
              )}

              {result.chemical_note && (
                <div className="flex items-start gap-2 text-[11px] text-slate-600">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                  <p>{result.chemical_note}</p>
                </div>
              )}

              {result.next_steps?.length > 0 && (
                <div>
                  <h3 className="font-bold text-slate-800 mb-1">Next steps</h3>
                  <ol className="list-decimal pl-5 space-y-0.5 text-slate-700">
                    {result.next_steps.map((s) => <li key={s}>{s}</li>)}
                  </ol>
                </div>
              )}

              <div>
                <h3 className="font-bold text-slate-700 mb-1.5">Top species matches</h3>
                <Candidates items={result.top_candidates} />
              </div>
              <ModelNote metrics={result.model_metrics} limitations={result.model_limitations} />
            </div>
          )}

          {(result || lowConfidence) && (
            <div className="flex justify-end">
              <button type="button" onClick={() => { setSelectedFile(null); setPreviewUrl(''); reset(); }}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50">
                Scan another photo
              </button>
            </div>
          )}
        </div>
      )}

      {selectedFarmId && pastScans.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-3">
          <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Recent pest identifications on this farm</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {pastScans.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2">
                <div>
                  <div className="font-semibold text-slate-800">{s.pest_group}</div>
                  {s.likely_species && <div className="text-slate-500">{s.likely_species}</div>}
                </div>
                <div className="text-right text-slate-500">
                  {s.confidence != null && <div className="font-mono">{pct(s.confidence)}</div>}
                  <div>{new Date(s.created_at).toLocaleDateString('en-IN')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 space-y-3">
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
