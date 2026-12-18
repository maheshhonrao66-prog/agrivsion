import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Server, Cpu, Database, HardDrive, ShieldCheck, 
  Activity, CheckCircle2, AlertTriangle, RefreshCw, 
  Layers, BarChart2, FileText, Users, MapPin, Eye
} from 'lucide-react';
import { aiService } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';

export default function AdminDashboard() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => aiService.getAdminOverview(),
    staleTime: 15000,
  });

  const stats = data?.stats || {};
  const infra = data?.infrastructure || {};
  const models = data?.models || [];
  const recentPredictions = data?.recentPredictions || [];
  const outcomes = data?.groundTruthOutcomes || [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                System Administration & ML Governance
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-mono">Telemetry & Model Surveillance</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              AgriVision AI Platform & Model Registry
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Production telemetry, microservices topology, model versions, evaluation metrics, and prediction audit trails.
            </p>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-purple-600' : ''}`} />
            <span>{isFetching ? 'Updating...' : 'Refresh Telemetry'}</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner message="Polling microservice infrastructure and model registry..." />
        </div>
      ) : (
        <>
          {/* 1. Infrastructure Health Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* FastAPI ML Microservice */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">FastAPI ML Service</span>
                <Cpu className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-black text-slate-900">Port 8000</div>
              <div className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-full ${infra.mlMicroservice?.status === 'healthy' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                <span className="font-semibold text-slate-700 capitalize">{infra.mlMicroservice?.status || 'offline'}</span>
                {infra.mlMicroservice?.version && <span className="text-slate-400 font-mono">v{infra.mlMicroservice.version}</span>}
              </div>
            </div>

            {/* Node.js Backend Gateway */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Node API Gateway</span>
                <Server className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-xl font-black text-slate-900">Port 5000</div>
              <div className="flex items-center gap-2 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="font-semibold text-slate-700">Healthy</span>
                <span className="text-slate-400 font-mono">{infra.apiServer?.uptime}s uptime</span>
              </div>
            </div>

            {/* PostgreSQL Primary DB */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Database Engine</span>
                <Database className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-xl font-black text-slate-900 truncate">
                {infra.database?.type || 'Unknown'}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-full ${infra.database?.connected ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                <span className="font-semibold text-slate-700">{infra.database?.connected ? 'Connected' : 'Not connected'}</span>
              </div>
            </div>

            {/* Object Storage */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Object Storage</span>
                <HardDrive className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xl font-black text-slate-900 capitalize truncate">
                {infra.storage?.driver || 'Unknown'}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span className="truncate">{infra.storage?.bucket ? `Bucket: ${infra.storage.bucket}` : infra.storage?.path || 'Local uploads directory'}</span>
              </div>
            </div>
          </div>

          {/* 2. Platform Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
              <div className="text-2xl font-black text-slate-900">{stats.totalUsers || 0}</div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">Registered Farmers</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
              <div className="text-2xl font-black text-slate-900">{stats.totalFarms || 0}</div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">Farms Monitored</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
              <div className="text-2xl font-black text-emerald-700">{stats.modelsCount ?? '—'}</div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">Active ML Pipelines</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
              <div className="text-2xl font-black text-blue-700">{stats.totalDiseaseScans || 0}</div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">Completed CV Diagnostics</div>
            </div>
          </div>

          {/* 3. Official Model Governance & Registry Table */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-700" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Production ML/DL Model Registry & Provenance
                </h2>
              </div>
              <span className="text-xs font-bold text-slate-400 font-mono">
                Strict Evidence-First
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Module</th>
                    <th className="py-2.5 px-3">Model Architecture</th>
                    <th className="py-2.5 px-3">Version</th>
                    <th className="py-2.5 px-3">Dataset Source & Provenance</th>
                    <th className="py-2.5 px-3">Key Evaluation Metrics</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {models.map((m) => {
                    let metrics = {};
                    try {
                      metrics = typeof m.evaluation_metrics_json === 'string' 
                        ? JSON.parse(m.evaluation_metrics_json) 
                        : (m.evaluation_metrics_json || {});
                    } catch {
                      metrics = {};
                    }

                    return (
                      <tr key={m.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-3 font-bold text-slate-900 capitalize">
                          {m.module_type?.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-700">
                          {m.algorithm || m.model_name}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600">
                          {m.version_tag || '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-500 max-w-xs truncate" title={m.dataset_source}>
                          {m.dataset_source}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-emerald-800">
                          {metrics.accuracy ? `Acc: ${(metrics.accuracy * 100).toFixed(1)}% ` : ''}
                          {metrics.r2_score ? `R²: ${metrics.r2_score} ` : ''}
                          {metrics.val_accuracy ? `Val Acc: ${(metrics.val_accuracy * 100).toFixed(1)}% ` : ''}
                          {metrics.mAP_50 ? `mAP@50: ${metrics.mAP_50} ` : ''}
                          {metrics.mask_mAP_50 ? `Mask mAP: ${metrics.mask_mAP_50} ` : ''}
                          {metrics.mae_inr ? `MAE: ₹${metrics.mae_inr} ` : ''}
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge status="healthy" label="Production Live" size="sm" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. Real-Time Inference Audit Log */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-700" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Recent Model Inference Audit Stream
                </h2>
              </div>
              <span className="text-xs text-slate-400 font-mono">Last 20 Invocations</span>
            </div>

            {recentPredictions.length > 0 ? (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {recentPredictions.map((req) => (
                  <div key={req.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 capitalize w-36 truncate">
                        {req.module_type?.replace(/_/g, ' ')}
                      </span>
                      <span className="text-slate-500 font-mono text-[11px] truncate max-w-sm">
                        {typeof req.input_snapshot_json === 'string' ? req.input_snapshot_json.slice(0, 80) : JSON.stringify(req.input_snapshot_json || {}).slice(0, 80)}...
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-slate-400 font-mono text-[11px]">
                        {new Date(req.created_at).toLocaleTimeString()}
                      </span>
                      <StatusBadge status={req.status === 'failed' ? 'critical' : req.status === 'completed' ? 'healthy' : 'neutral'} label={req.status || 'unknown'} size="sm" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No recent prediction events logged yet.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
