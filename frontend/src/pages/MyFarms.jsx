import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  Building2, MapPin, Plus, Check, Edit2, 
  Sprout, Droplets, FlaskConical, Calendar, 
  ShieldCheck, AlertCircle, ArrowRight, X,
  User, Phone, Mail, Award, Clock, RefreshCw,
  Layers, CheckCircle2
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { farmService } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorAlert from '../components/ErrorAlert';

export default function MyFarms() {
  const { 
    farms, 
    selectedFarmId, 
    selectFarm, 
    selectedFarm, 
    farmContext, 
    refetchFarms, 
    refetchContext,
    isLoadingFarms,
    isLoadingContext 
  } = useFarm();
  const { user, updateProfile } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview'); // overview, soil, crops
  const [showAddFarmModal, setShowAddFarmModal] = useState(false);
  const [showEditFarmModal, setShowEditFarmModal] = useState(false);
  const [showAddCropModal, setShowAddCropModal] = useState(false);
  const [showAddSoilModal, setShowAddSoilModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Profile Form State
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    preferred_language: user?.preferred_language || 'en',
  });

  const today = new Date().toISOString().split('T')[0];
  const EMPTY_FARM = {
    name: '', location_name: '', farm_size_acres: '', soil_type: '', irrigation_type: '',
    water_availability: 'Moderate', state: '', district: '', village: '', latitude: '', longitude: '',
  };

  // New Farm Form State (nothing pre-filled: location must come from the farmer or GPS)
  const [farmForm, setFarmForm] = useState(EMPTY_FARM);

  // Edit Farm Form State
  const [editFarmForm, setEditFarmForm] = useState(EMPTY_FARM);

  // New Crop Cycle State (target yield entered in quintals/acre, stored in kg/acre)
  const EMPTY_CROP = { crop_name: '', crop_variety: '', sowing_date: today, growth_stage: '', area_acres: '', target_yield_q: '' };
  const [cropForm, setCropForm] = useState(EMPTY_CROP);

  // Soil Record State
  const EMPTY_SOIL = {
    nitrogen_n: '', phosphorus_p: '', potassium_k: '', ph: '', organic_carbon: '',
    electrical_conductivity: '', lab_name: '', sample_date: today,
  };
  const [soilForm, setSoilForm] = useState(EMPTY_SOIL);

  // Fertilizer application State
  const [showFertModal, setShowFertModal] = useState(false);
  const EMPTY_FERT = { fertilizer_type: '', quantity_kg: '', application_date: today, method: 'broadcasting' };
  const [fertForm, setFertForm] = useState(EMPTY_FERT);

  const [formError, setFormError] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);

  // Fills latitude/longitude from the device GPS into the given form setter.
  const fillFromGps = (setter) => {
    if (!navigator.geolocation) { setFormError('This browser cannot provide GPS location. Enter latitude and longitude manually.'); return; }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setter((prev) => ({ ...prev, latitude: pos.coords.latitude.toFixed(5), longitude: pos.coords.longitude.toFixed(5) }));
        setGpsBusy(false);
        setFormError('');
      },
      () => { setGpsBusy(false); setFormError('Could not read GPS location. Allow location access or enter coordinates manually.'); },
      { timeout: 10000, enableHighAccuracy: true },
    );
  };

  // Converts '' to undefined and numeric strings to numbers for the given keys.
  const clean = (obj, numericKeys) => Object.fromEntries(Object.entries(obj)
    .filter(([, v]) => v !== '' && v !== null && v !== undefined)
    .map(([k, v]) => [k, numericKeys.includes(k) ? Number(v) : v]));

  const showNotification = (msg) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 4000);
  };

  // Mutations
  const createFarmMutation = useMutation({
    mutationFn: (data) => farmService.createFarm(data),
    onSuccess: (res) => {
      refetchFarms();
      setShowAddFarmModal(false);
      if (res?.farm?.id) {
        selectFarm(res.farm.id);
      }
      setFarmForm(EMPTY_FARM);
      setActiveTab('soil');
      showNotification('Farm saved. Next: add a soil test and your current crop.');
    },
    onError: (err) => setFormError(err.message),
  });

  const updateFarmMutation = useMutation({
    mutationFn: (data) => farmService.updateFarm(selectedFarmId, data),
    onSuccess: () => {
      refetchFarms();
      refetchContext();
      setShowEditFarmModal(false);
      showNotification('Farm updated.');
    },
    onError: (err) => setFormError(err.message),
  });

  const addCropMutation = useMutation({
    mutationFn: (data) => farmService.addCropCycle(selectedFarmId, data),
    onSuccess: () => {
      refetchContext();
      setShowAddCropModal(false);
      setCropForm(EMPTY_CROP);
      showNotification('Crop saved.');
    },
    onError: (err) => setFormError(err.message),
  });

  const addSoilMutation = useMutation({
    mutationFn: (data) => farmService.addSoilRecord(selectedFarmId, data),
    onSuccess: () => {
      refetchContext();
      setShowAddSoilModal(false);
      showNotification('Soil test saved.');
    },
    onError: (err) => setFormError(err.message),
  });

  const fertAppsQuery = useQuery({
    queryKey: ['fertilizer-apps', selectedFarmId],
    queryFn: () => farmService.getFertilizerApps(selectedFarmId),
    enabled: Boolean(selectedFarmId),
  });

  const addFertMutation = useMutation({
    mutationFn: (data) => farmService.addFertilizerApp(selectedFarmId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fertilizer-apps', selectedFarmId] });
      setShowFertModal(false);
      setFertForm(EMPTY_FERT);
      showNotification('Fertilizer application recorded.');
    },
    onError: (err) => setFormError(err.message),
  });

  const updateProfileMutation = useMutation({
    mutationFn: (data) => updateProfile(data),
    onSuccess: () => {
      refetchContext();
      setShowEditProfileModal(false);
      showNotification('Profile updated.');
    },
    onError: (err) => setFormError(err.message),
  });

  const soil = farmContext?.soil;
  const activeCrop = farmContext?.activeCrop;
  const historicalCrops = farmContext?.historicalCrops || [];
  const completeness = farmContext?.contextCompleteness?.scorePct;

  const currentArea = selectedFarm?.farm_size_acres;
  const fertApps = (fertAppsQuery.data?.fertilizerApplications || []).filter((a) => !activeCrop || a.crop_cycle_id === activeCrop.id);
  const openModal = (setter) => { setFormError(''); setter(true); };

  // Soil Health Card rating bands commonly used in India (kg/ha, available nutrients).
  const rate = (v, low, high) => (v == null ? null : v < low ? 'Low' : v > high ? 'High' : 'Medium');
  const badgeFor = (r) => (r === 'Low' ? 'warning' : r === 'High' ? 'healthy' : 'info');
  const phLabel = (v) => (v == null ? null : v < 6.5 ? 'Acidic' : v > 7.5 ? 'Alkaline' : 'Neutral');
  const ecLabel = (v) => (v == null ? null : v < 1 ? 'Normal' : v <= 2 ? 'Critical for sensitive crops' : 'Injurious to most crops');

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-900 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMsg('')} className="text-emerald-700 dark:text-emerald-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Farmer Profile Summary Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-700 dark:bg-emerald-600 text-white flex items-center justify-center font-black text-xl shadow-sm shrink-0">
              {user?.full_name ? user.full_name.slice(0, 1).toUpperCase() : 'F'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  {user?.full_name || 'Farmer Account'}
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/50 dark:border-emerald-800/50">
                  {user?.role || 'Farmer'}
                </span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                  Farm profile: {completeness != null ? `${completeness}%` : '—'}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{user?.email}</span>
                </span>
                {user?.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{user.phone}</span>
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{farmContext?.locationName || selectedFarm?.location_name || 'No farm yet'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <button
              type="button"
              onClick={() => {
                setProfileForm({
                  full_name: user?.full_name || '',
                  phone: user?.phone || '',
                  preferred_language: user?.preferred_language || 'en',
                });
                setShowEditProfileModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                refetchFarms();
                refetchContext();
                showNotification('Refreshed farm telemetry.');
              }}
              className="p-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-lg shadow-xs transition-colors"
              title="Refresh Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Farm Holdings & Selection Header */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Farm Holdings & Agricultural Assets
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Manage multi-farm boundaries, soil health cards, irrigation infrastructure, and active crop cycles.
            </p>
          </div>

          <button
            type="button"
            onClick={() => { setFarmForm(EMPTY_FARM); openModal(setShowAddFarmModal); }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Register New Farm</span>
          </button>
        </div>

        {farms.length === 0 && !isLoadingFarms && (
          <div className="mt-5 p-6 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center text-xs text-slate-500 space-y-1">
            <div className="font-semibold text-slate-700 dark:text-slate-300">No farms yet</div>
            <p>Register your farm with its GPS location. Weather, crop and fertilizer advice all use it.</p>
          </div>
        )}

        {/* Farm Cards Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {farms.map((farm) => {
            const isSelected = farm.id === selectedFarmId;
            const sizeAcres = farm.farm_size_acres;
            return (
              <div
                key={farm.id}
                onClick={() => selectFarm(farm.id)}
                className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                  isSelected
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40 shadow-xs ring-1 ring-emerald-600/30 dark:ring-emerald-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="font-bold text-slate-900 dark:text-white text-sm">{farm.name}</div>
                  {isSelected && (
                    <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-200/50 dark:border-emerald-800/50">
                      Active
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                  <span className="truncate">{farm.location_name}</span>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono">
                  <span>{sizeAcres} Acres</span>
                  <span>{farm.soil_type || '—'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Tabs: Farm Assets | Soil Health Card | Crop Cycles */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
        <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs font-semibold px-4 pt-2 gap-2 bg-slate-50/50 dark:bg-slate-800/50">
          {[
            { id: 'overview', label: 'Farm Assets & Infrastructure' },
            { id: 'soil', label: 'Soil Health Card' },
            { id: 'crops', label: 'Active Crop Cycles' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 border-b-2 transition-colors -mb-px ${
                activeTab === tab.id
                  ? 'border-emerald-700 dark:border-emerald-400 text-emerald-900 dark:text-emerald-300 font-bold bg-white dark:bg-slate-900 rounded-t-lg'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Farm Parameters</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedFarm?.name || 'No farm selected'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditFarmForm({
                      ...EMPTY_FARM,
                      name: selectedFarm?.name || '',
                      location_name: selectedFarm?.location_name || '',
                      farm_size_acres: currentArea ?? '',
                      soil_type: selectedFarm?.soil_type || '',
                      irrigation_type: selectedFarm?.irrigation_type || '',
                      water_availability: selectedFarm?.water_availability || 'Moderate',
                      state: farmContext?.location?.state || '',
                      district: farmContext?.location?.district || '',
                      latitude: selectedFarm?.latitude ?? '',
                      longitude: selectedFarm?.longitude ?? '',
                    });
                    openModal(setShowEditFarmModal);
                  }}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Farm Holdings</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                  title="Total Farm Area"
                  value={currentArea ?? '—'}
                  unit="Acres"
                  icon={Building2}
                  subtitle="Total holding"
                />
                <MetricCard
                  title="Dominant Soil Texture"
                  value={selectedFarm?.soil_type || '—'}
                  icon={Sprout}
                  subtitle="As entered for this farm"
                />
                <MetricCard
                  title="Irrigation Infrastructure"
                  value={selectedFarm?.irrigation_type || '—'}
                  icon={Droplets}
                  subtitle="Irrigation method"
                />
                <MetricCard
                  title="Water Availability"
                  value={selectedFarm?.water_availability || '—'}
                  icon={Droplets}
                  subtitle="Source reliability"
                />
              </div>

              {/* Geographic Coordinates & Agro-Climatic Zone */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Location</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedFarm?.latitude != null ? `${Number(selectedFarm.latitude).toFixed(5)}°, ${Number(selectedFarm.longitude).toFixed(5)}°` : 'Coordinates missing: edit the farm to add them'}
                  </div>
                </div>
                <p>
                  {[farmContext?.location?.village, farmContext?.location?.district, farmContext?.location?.state].filter(Boolean).join(', ') || 'District and state not recorded'}
                  {farmContext?.location?.agroClimaticZone ? ` • ${farmContext.location.agroClimaticZone}` : ''}. Weather, harvest timing and the copilot use these coordinates.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: SOIL HEALTH CARD */}
          {activeTab === 'soil' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Soil Test</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Latest laboratory soil test for {selectedFarm?.name || 'this farm'}. Fertilizer and crop advice use these values.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!selectedFarmId}
                  onClick={() => { setSoilForm(EMPTY_SOIL); openModal(setShowAddSoilModal); }}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Soil Test</span>
                </button>
              </div>

              {soil ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                      { label: 'Available Nitrogen (N)', v: soil.n, unit: 'kg/ha', r: rate(soil.n, 280, 560), note: 'Low <280, Medium 280–560, High >560' },
                      { label: 'Available Phosphorus (P)', v: soil.p, unit: 'kg/ha', r: rate(soil.p, 10, 25), note: 'Low <10, Medium 10–25, High >25' },
                      { label: 'Available Potassium (K)', v: soil.k, unit: 'kg/ha', r: rate(soil.k, 108, 280), note: 'Low <108, Medium 108–280, High >280' },
                      { label: 'Soil pH', v: soil.ph, unit: '', r: phLabel(soil.ph), note: 'Neutral 6.5–7.5' },
                      { label: 'Organic Carbon', v: soil.organicCarbon ?? soil.organic_carbon, unit: '%', r: rate(soil.organicCarbon ?? soil.organic_carbon, 0.5, 0.75), note: 'Low <0.5, Medium 0.5–0.75, High >0.75' },
                      { label: 'Salinity (EC)', v: soil.electricalConductivity ?? soil.electrical_conductivity, unit: 'dS/m', r: ecLabel(soil.electricalConductivity ?? soil.electrical_conductivity), note: 'Normal <1 dS/m' },
                    ].map((c) => (
                      <div key={c.label} className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">{c.label}</div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white">
                          {c.v ?? '—'} {c.v != null && <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{c.unit}</span>}
                        </div>
                        {c.r ? <StatusBadge status={c.r === 'Low' || c.r === 'Acidic' || c.r === 'Alkaline' || c.r.startsWith('Critical') || c.r.startsWith('Injurious') ? 'warning' : badgeFor(c.r)} label={c.r} /> : <span className="text-[11px] text-slate-400">Not recorded</span>}
                        <div className="text-[10px] text-slate-400">{c.note}</div>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <strong>Laboratory:</strong> {soil.labName ?? soil.lab_name ?? 'not recorded'}
                    </div>
                    <div className="font-mono">
                      Sample date: {String(soil.sampleDate ?? soil.sample_date ?? '').slice(0, 10) || 'unknown'}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">Rating bands are general Soil Health Card guidelines; your lab report may use different methods or units.</p>
                </div>
              ) : (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                  <FlaskConical className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">No soil test recorded</div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
                    Enter N, P, K (kg/ha) and pH from your Soil Health Card or lab report. Without it, fertilizer doses cannot be calculated.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CROPS */}
          {activeTab === 'crops' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Current Crop</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Crop, sowing date, area and target yield for this season</p>
                </div>

                <button
                  type="button"
                  disabled={!selectedFarmId}
                  onClick={() => { setCropForm(EMPTY_CROP); openModal(setShowAddCropModal); }}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Crop</span>
                </button>
              </div>

              {activeCrop ? (
                <div className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base">🌾</span>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">
                          {activeCrop.cropName ?? activeCrop.crop_name}
                        </h4>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 font-semibold">
                          {activeCrop.cropVariety ? `(${activeCrop.cropVariety})` : ''}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Sown {String(activeCrop.sowingDate ?? '').slice(0, 10) || 'date not recorded'}{activeCrop.daysSinceSowing != null ? ` • ${activeCrop.daysSinceSowing} days ago` : ''}
                      </div>
                    </div>

                    {activeCrop.growthStage && <StatusBadge status="info" label={activeCrop.growthStage} />}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Allocated Field Area</div>
                      <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                        {activeCrop.areaAcres ?? '—'} Acres
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Target Yield</div>
                      <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                        {activeCrop.targetYield != null ? `${(Number(activeCrop.targetYield) / 100).toFixed(1)} q/acre` : 'not set'}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Phenological Stage</div>
                      <div className="font-bold text-emerald-800 dark:text-emerald-300 mt-0.5">
                        {activeCrop.growthStage ?? '—'}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Fertilizer records</div>
                      <div className="font-bold text-slate-900 dark:text-white mt-0.5">{fertApps.length} application(s)</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                  <Sprout className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">No current crop</div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
                    Add the crop you are growing with its sowing date and area to get harvest timing, yield estimates and fertilizer plans.
                  </p>
                </div>
              )}

              {activeCrop && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Fertilizer applied this season</h4>
                    <button
                      type="button"
                      onClick={() => { setFertForm(EMPTY_FERT); openModal(setShowFertModal); }}
                      className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" /> Record application
                    </button>
                  </div>
                  {fertApps.length > 0 ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 text-xs">
                      {fertApps.map((a) => (
                        <div key={a.id} className="p-3 flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-white">{a.fertilizer_type}</span>
                          <span className="text-slate-500 dark:text-slate-400">{a.quantity_kg} kg • {String(a.application_date).slice(0, 10)} • {a.method}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      No applications recorded. Yield estimates use these records to work out N, P and K applied per acre.
                    </p>
                  )}
                </div>
              )}

              {/* Historical Crop Rotations */}
              {historicalCrops.length > 0 && (
                <div className="mt-6 space-y-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Previous Crop Rotations</span>
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                    {historicalCrops.map((hCrop) => (
                      <div key={hCrop.id} className="p-3.5 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {hCrop.crop_name}{hCrop.crop_variety ? ` (${hCrop.crop_variety})` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Planted: {hCrop.sowing_date} • Area: {hCrop.area_acres} Acres
                          </div>
                        </div>
                        <StatusBadge status="neutral" label={hCrop.status || '—'} size="sm" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MODAL: REGISTER NEW FARM */}
      {showAddFarmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Register New Farm Holding
              </h3>
              <button
                type="button"
                onClick={() => setShowAddFarmModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError('');
                createFarmMutation.mutate(clean(farmForm, ['farm_size_acres', 'latitude', 'longitude']));
              }}
              className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1"
            >
              {formError && <ErrorAlert message={formError} onRetry={() => setFormError('')} />}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Farm Name</label>
                <input
                  type="text"
                  required
                  value={farmForm.name}
                  onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })}
                  placeholder="e.g. River-side plot"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Village / Location name</label>
                <input
                  type="text"
                  required
                  value={farmForm.location_name}
                  onChange={(e) => setFarmForm({ ...farmForm, location_name: e.target.value })}
                  placeholder="Village or nearest town"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">State</label>
                  <input type="text" required value={farmForm.state} onChange={(e) => setFarmForm({ ...farmForm, state: e.target.value })} placeholder="e.g. Maharashtra" className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">District</label>
                  <input type="text" required value={farmForm.district} onChange={(e) => setFarmForm({ ...farmForm, district: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
              </div>

              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">Farm location (GPS)</span>
                  <button type="button" onClick={() => fillFromGps(setFarmForm)} disabled={gpsBusy}
                    className="px-2.5 py-1 bg-emerald-700 text-white rounded-md font-semibold flex items-center gap-1 disabled:opacity-50">
                    <MapPin className="w-3.5 h-3.5" /> {gpsBusy ? 'Locating...' : 'Use my location'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" min="-90" max="90" required placeholder="Latitude" value={farmForm.latitude}
                    onChange={(e) => setFarmForm({ ...farmForm, latitude: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                  <input type="number" step="any" min="-180" max="180" required placeholder="Longitude" value={farmForm.longitude}
                    onChange={(e) => setFarmForm({ ...farmForm, longitude: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
                <p className="text-[10px] text-slate-500">Stand on the field and tap the button, or copy coordinates from a map app. Weather and harvest timing use this point.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Total Acres</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    required
                    value={farmForm.farm_size_acres}
                    onChange={(e) => setFarmForm({ ...farmForm, farm_size_acres: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Soil Type</label>
                  <select
                    required
                    value={farmForm.soil_type}
                    onChange={(e) => setFarmForm({ ...farmForm, soil_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="" disabled>Select</option>
                    <option value="Black">Black (cotton) soil</option>
                    <option value="Red">Red / laterite</option>
                    <option value="Alluvial">Alluvial</option>
                    <option value="Clay">Clay / clay loam</option>
                    <option value="Sandy loam">Sandy loam</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Irrigation Type</label>
                  <select
                    required
                    value={farmForm.irrigation_type}
                    onChange={(e) => setFarmForm({ ...farmForm, irrigation_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="" disabled>Select</option>
                    <option value="Drip">Drip</option>
                    <option value="Sprinkler">Sprinkler</option>
                    <option value="Canal / Flood">Canal / flood / furrow</option>
                    <option value="Tube Well">Tube well</option>
                    <option value="Rainfed">Rainfed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Water Availability</label>
                  <select
                    value={farmForm.water_availability}
                    onChange={(e) => setFarmForm({ ...farmForm, water_availability: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="High">High (Perennial)</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Low">Low</option>
                    <option value="Seasonal">Seasonal</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={createFarmMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {createFarmMutation.isPending ? 'Saving...' : 'Register Farm'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT FARM PROFILE */}
      {showEditFarmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Edit Farm Holdings Details
              </h3>
              <button
                type="button"
                onClick={() => setShowEditFarmModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError('');
                updateFarmMutation.mutate(clean(editFarmForm, ['farm_size_acres', 'latitude', 'longitude']));
              }}
              className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1"
            >
              {formError && <ErrorAlert message={formError} onRetry={() => setFormError('')} />}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Farm Name</label>
                <input
                  type="text"
                  required
                  value={editFarmForm.name}
                  onChange={(e) => setEditFarmForm({ ...editFarmForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Location Name</label>
                <input
                  type="text"
                  required
                  value={editFarmForm.location_name}
                  onChange={(e) => setEditFarmForm({ ...editFarmForm, location_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">State</label>
                  <input type="text" required value={editFarmForm.state} onChange={(e) => setEditFarmForm({ ...editFarmForm, state: e.target.value })} placeholder="e.g. Maharashtra" className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">District</label>
                  <input type="text" required value={editFarmForm.district} onChange={(e) => setEditFarmForm({ ...editFarmForm, district: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
              </div>

              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">Farm location (GPS)</span>
                  <button type="button" onClick={() => fillFromGps(setEditFarmForm)} disabled={gpsBusy}
                    className="px-2.5 py-1 bg-emerald-700 text-white rounded-md font-semibold flex items-center gap-1 disabled:opacity-50">
                    <MapPin className="w-3.5 h-3.5" /> {gpsBusy ? 'Locating...' : 'Use my location'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" min="-90" max="90" required placeholder="Latitude" value={editFarmForm.latitude}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, latitude: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                  <input type="number" step="any" min="-180" max="180" required placeholder="Longitude" value={editFarmForm.longitude}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, longitude: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
                <p className="text-[10px] text-slate-500">Stand on the field and tap the button, or copy coordinates from a map app. Weather and harvest timing use this point.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Farm Size (Acres)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={editFarmForm.farm_size_acres}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, farm_size_acres: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Soil Texture</label>
                  <select
                    value={editFarmForm.soil_type}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, soil_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="" disabled>Select</option>
                    <option value="Black">Black (cotton) soil</option>
                    <option value="Red">Red / laterite</option>
                    <option value="Alluvial">Alluvial</option>
                    <option value="Clay">Clay / clay loam</option>
                    <option value="Sandy loam">Sandy loam</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Irrigation System</label>
                  <select
                    value={editFarmForm.irrigation_type}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, irrigation_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="" disabled>Select</option>
                    <option value="Drip">Drip</option>
                    <option value="Sprinkler">Sprinkler</option>
                    <option value="Canal / Flood">Canal / flood / furrow</option>
                    <option value="Tube Well">Tube well</option>
                    <option value="Rainfed">Rainfed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Water Availability</label>
                  <select
                    value={editFarmForm.water_availability}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, water_availability: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="High">High</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Low">Low</option>
                    <option value="Seasonal">Seasonal</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={updateFarmMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {updateFarmMutation.isPending ? 'Updating...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT FARMER PROFILE */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Edit Farmer Profile
              </h3>
              <button
                type="button"
                onClick={() => setShowEditProfileModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError('');
                updateProfileMutation.mutate(profileForm);
              }}
              className="space-y-3 text-xs"
            >
              {formError && <ErrorAlert message={formError} onRetry={() => setFormError('')} />}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                  placeholder="e.g. Ramesh Patel"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Contact Phone</label>
                <input
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Primary Language</label>
                <select
                  value={profileForm.preferred_language}
                  onChange={(e) => setProfileForm({ ...profileForm, preferred_language: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                >
                  <option value="en">English (Standard Indian Agro-Economics)</option>
                  <option value="mr">मराठी (Maharashtra Agri)</option>
                  <option value="hi">हिंदी (Hindi Agri)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={updateProfileMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {updateProfileMutation.isPending ? 'Updating...' : 'Update Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD SOIL RECORD */}
      {showAddSoilModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Add Soil Test
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSoilModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError('');
                addSoilMutation.mutate(clean(soilForm, ['nitrogen_n', 'phosphorus_p', 'potassium_k', 'ph', 'organic_carbon', 'electrical_conductivity']));
              }}
              className="space-y-3 text-xs"
            >
              {formError && <ErrorAlert message={formError} onRetry={() => setFormError('')} />}
              <p className="text-[11px] text-slate-500">Copy the values from your Soil Health Card or lab report. N, P, K are available nutrients in kg/ha.</p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">N (kg/ha)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={soilForm.nitrogen_n}
                    onChange={(e) => setSoilForm({ ...soilForm, nitrogen_n: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">P (kg/ha)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={soilForm.phosphorus_p}
                    onChange={(e) => setSoilForm({ ...soilForm, phosphorus_p: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">K (kg/ha)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={soilForm.potassium_k}
                    onChange={(e) => setSoilForm({ ...soilForm, potassium_k: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">pH Level (3.0 - 11.0)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="3"
                    max="11"
                    required
                    value={soilForm.ph}
                    onChange={(e) => setSoilForm({ ...soilForm, ph: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Organic Carbon (%)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    placeholder="optional"
                    value={soilForm.organic_carbon}
                    onChange={(e) => setSoilForm({ ...soilForm, organic_carbon: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Salinity EC (dS/m)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="optional"
                    value={soilForm.electrical_conductivity}
                    onChange={(e) => setSoilForm({ ...soilForm, electrical_conductivity: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sample Date</label>
                  <input
                    type="date"
                    required
                    max={today}
                    value={soilForm.sample_date}
                    onChange={(e) => setSoilForm({ ...soilForm, sample_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Testing Laboratory Name</label>
                <input
                  type="text"
                  value={soilForm.lab_name}
                  onChange={(e) => setSoilForm({ ...soilForm, lab_name: e.target.value })}
                  placeholder="optional"
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={addSoilMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {addSoilMutation.isPending ? 'Saving...' : 'Save Soil Test'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD CROP CYCLE */}
      {showAddCropModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Add Current Crop
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCropModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError('');
                const { target_yield_q, ...rest } = cropForm;
                addCropMutation.mutate({
                  ...clean(rest, ['area_acres']),
                  ...(target_yield_q !== '' ? { target_yield: Number(target_yield_q) * 100 } : {}),
                  status: 'active',
                });
              }}
              className="space-y-3 text-xs"
            >
              {formError && <ErrorAlert message={formError} onRetry={() => setFormError('')} />}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Crop Name</label>
                  <select
                    required
                    value={cropForm.crop_name}
                    onChange={(e) => setCropForm({ ...cropForm, crop_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="" disabled>Select</option>
                    <option value="Tomato">Tomato</option>
                    <option value="Onion">Onion</option>
                    <option value="Potato">Potato</option>
                    <option value="Groundnut">Groundnut</option>
                    <option value="Pigeonpeas">Pigeon pea (Tur)</option>
                    <option value="Rice">Rice (Paddy)</option>
                    <option value="Wheat">Wheat</option>
                    <option value="Cotton">Cotton</option>
                    <option value="Soybean">Soybean</option>
                    <option value="Maize">Maize</option>
                    <option value="Sugarcane">Sugarcane</option>
                    <option value="Banana">Banana</option>
                    <option value="Mango">Mango</option>
                    <option value="Chickpea">Chickpea</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Variety / Hybrid</label>
                  <input
                    type="text"
                    value={cropForm.crop_variety}
                    onChange={(e) => setCropForm({ ...cropForm, crop_variety: e.target.value })}
                    placeholder="optional"
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Growth Stage</label>
                  <select
                    required
                    value={cropForm.growth_stage}
                    onChange={(e) => setCropForm({ ...cropForm, growth_stage: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="" disabled>Select</option>
                    <option value="Sowing">Sowing / Germination</option>
                    <option value="Vegetative">Vegetative</option>
                    <option value="Flowering">Flowering</option>
                    <option value="Grain Filling">Grain / Fruit Filling</option>
                    <option value="Maturity">Maturity / Ripening</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Planting Date</label>
                  <input
                    type="date"
                    required
                    max={today}
                    value={cropForm.sowing_date}
                    onChange={(e) => setCropForm({ ...cropForm, sowing_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Cultivated Area (Acres)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    required
                    value={cropForm.area_acres}
                    onChange={(e) => setCropForm({ ...cropForm, area_acres: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Target Yield (quintals/acre)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    placeholder="optional, needed for fertilizer plan"
                    value={cropForm.target_yield_q}
                    onChange={(e) => setCropForm({ ...cropForm, target_yield_q: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={addCropMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {addCropMutation.isPending ? 'Saving...' : 'Save Crop'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD FERTILIZER APPLICATION */}
      {showFertModal && activeCrop && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Record Fertilizer Application</h3>
              <button type="button" onClick={() => setShowFertModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError('');
                addFertMutation.mutate({ ...clean(fertForm, ['quantity_kg']), crop_cycle_id: activeCrop.id, growth_stage: activeCrop.growthStage || undefined });
              }}
              className="space-y-3 text-xs"
            >
              {formError && <ErrorAlert message={formError} onRetry={() => setFormError('')} />}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Fertilizer</label>
                <input type="text" required list="fert-types" value={fertForm.fertilizer_type}
                  onChange={(e) => setFertForm({ ...fertForm, fertilizer_type: e.target.value })}
                  placeholder="e.g. Urea, DAP, MOP, 10:26:26" className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                <datalist id="fert-types">
                  {['Urea', 'DAP', 'MOP', 'SSP', 'CAN', 'Ammonium Sulphate', '10:26:26', '12:32:16', '19:19:19', '20:20:0'].map((f) => <option key={f} value={f} />)}
                </datalist>
                <p className="text-[10px] text-slate-500 mt-1">Use a product name above or an N:P:K grade like 10:26:26 so nutrients can be calculated.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Quantity (kg, whole crop area)</label>
                  <input type="number" step="any" min="0.1" required value={fertForm.quantity_kg}
                    onChange={(e) => setFertForm({ ...fertForm, quantity_kg: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Date</label>
                  <input type="date" required max={today} value={fertForm.application_date}
                    onChange={(e) => setFertForm({ ...fertForm, application_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Method</label>
                <select value={fertForm.method} onChange={(e) => setFertForm({ ...fertForm, method: e.target.value })} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs">
                  <option value="broadcasting">Broadcasting</option>
                  <option value="band placement">Band placement</option>
                  <option value="fertigation">Fertigation (drip)</option>
                  <option value="foliar spray">Foliar spray</option>
                  <option value="top dressing">Top dressing</option>
                </select>
              </div>
              <button type="submit" disabled={addFertMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold shadow-xs transition-colors mt-2 disabled:opacity-50">
                {addFertMutation.isPending ? 'Saving...' : 'Save'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
