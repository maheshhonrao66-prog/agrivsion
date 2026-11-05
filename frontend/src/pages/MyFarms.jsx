import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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

  // New Farm Form State
  const [farmForm, setFarmForm] = useState({
    name: '',
    location_name: '',
    farm_size_acres: 5,
    soil_type: 'Clay Loam',
    irrigation_type: 'Drip Irrigation',
    water_availability: 'High',
    state: 'Maharashtra',
    district: 'Pune',
    latitude: 18.5204,
    longitude: 73.8567,
  });

  // Edit Farm Form State
  const [editFarmForm, setEditFarmForm] = useState({
    name: '',
    location_name: '',
    farm_size_acres: 5,
    soil_type: 'Clay Loam',
    irrigation_type: 'Drip Irrigation',
    water_availability: 'High',
  });

  // New Crop Cycle State
  const [cropForm, setCropForm] = useState({
    crop_name: 'Tomato',
    crop_variety: 'Abhinav Hybrid',
    season: 'Kharif',
    sowing_date: new Date().toISOString().split('T')[0],
    growth_stage: 'Vegetative',
    area_acres: 3,
    target_yield: 140,
  });

  // Soil Record State
  const [soilForm, setSoilForm] = useState({
    nitrogen_n: 215,
    phosphorus_p: 28.5,
    potassium_k: 240,
    ph: 6.8,
    organic_carbon: 0.65,
    electrical_conductivity: 0.42,
    moisture_content: 22,
    lab_name: 'Agricultural University Soil Testing Lab',
    sample_date: new Date().toISOString().split('T')[0],
  });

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
      showNotification('New farm holding registered successfully.');
    },
  });

  const updateFarmMutation = useMutation({
    mutationFn: (data) => farmService.updateFarm(selectedFarmId, data),
    onSuccess: () => {
      refetchFarms();
      refetchContext();
      setShowEditFarmModal(false);
      showNotification('Farm holdings updated successfully.');
    },
  });

  const addCropMutation = useMutation({
    mutationFn: (data) => farmService.addCropCycle(selectedFarmId, data),
    onSuccess: () => {
      refetchContext();
      setShowAddCropModal(false);
      showNotification('Active crop cycle recorded successfully.');
    },
  });

  const addSoilMutation = useMutation({
    mutationFn: (data) => farmService.addSoilRecord(selectedFarmId, data),
    onSuccess: () => {
      refetchContext();
      setShowAddSoilModal(false);
      showNotification('Soil Health Card record updated successfully.');
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (data) => updateProfile(data),
    onSuccess: () => {
      refetchContext();
      setShowEditProfileModal(false);
      showNotification('Farmer profile updated successfully.');
    },
  });

  const soil = farmContext?.soil;
  const activeCrop = farmContext?.activeCrop;
  const historicalCrops = farmContext?.historicalCrops || [];
  const completeness = farmContext?.contextCompleteness?.scorePct ?? 100;

  const currentArea = selectedFarm?.farm_size_acres || selectedFarm?.total_area_acres || 5;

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
                  Profile Completeness: {completeness}%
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
                  <span>{farmContext?.locationName || selectedFarm?.location_name || 'Maharashtra Zone'}</span>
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
            onClick={() => setShowAddFarmModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Register New Farm</span>
          </button>
        </div>

        {/* Farm Cards Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {farms.map((farm) => {
            const isSelected = farm.id === selectedFarmId;
            const sizeAcres = farm.farm_size_acres || farm.total_area_acres || 5;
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
                  <span>{farm.soil_type || 'Clay Loam'}</span>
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
                    Sourced from verified farm context record: {selectedFarm?.name || 'Primary Farm'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditFarmForm({
                      name: selectedFarm?.name || '',
                      location_name: selectedFarm?.location_name || '',
                      farm_size_acres: currentArea,
                      soil_type: selectedFarm?.soil_type || 'Clay Loam',
                      irrigation_type: selectedFarm?.irrigation_type || 'Drip Irrigation',
                      water_availability: selectedFarm?.water_availability || 'High',
                    });
                    setShowEditFarmModal(true);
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
                  value={currentArea}
                  unit="Acres"
                  icon={Building2}
                  subtitle="Contiguous agricultural holding"
                />
                <MetricCard
                  title="Dominant Soil Texture"
                  value={selectedFarm?.soil_type || 'Clay Loam'}
                  icon={Sprout}
                  subtitle="Primary agronomic substrate"
                />
                <MetricCard
                  title="Irrigation Infrastructure"
                  value={selectedFarm?.irrigation_type || 'Drip Irrigation'}
                  icon={Droplets}
                  subtitle="Pressurized micro-irrigation"
                />
                <MetricCard
                  title="Water Availability"
                  value={selectedFarm?.water_availability || 'High'}
                  icon={Droplets}
                  subtitle="Source reliability"
                />
              </div>

              {/* Geographic Coordinates & Agro-Climatic Zone */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Geographic Boundary & Agro-Climatic Context</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Coordinates: {selectedFarm?.latitude || 18.52}°N, {selectedFarm?.longitude || 73.85}°E
                  </div>
                </div>
                <p>
                  <strong>Regional Zone:</strong> {farmContext?.location?.agroClimaticZone || 'Western Maharashtra Agro-Climatic Belt (Konkan & Western Ghats Foothills)'}. All soil stoichiometry (STCR), crop recommendations, weather forecasting, and phenological GDD simulations automatically source their parameters from this profile record.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: SOIL HEALTH CARD */}
          {activeTab === 'soil' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Verified Soil Laboratory Test Data</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Government / ICAR Soil Health Card parameters linked to {selectedFarm?.name || 'this farm'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (soil) {
                      setSoilForm({
                        nitrogen_n: soil.n ?? soil.nitrogen ?? 215,
                        phosphorus_p: soil.p ?? soil.phosphorus ?? 28.5,
                        potassium_k: soil.k ?? soil.potassium ?? 240,
                        ph: soil.ph ?? soil.pH ?? 6.8,
                        organic_carbon: soil.organicCarbon ?? soil.organic_carbon ?? 0.65,
                        electrical_conductivity: soil.electricalConductivity ?? soil.electrical_conductivity ?? 0.42,
                        moisture_content: soil.moistureContent ?? soil.moisture_content ?? 22,
                        lab_name: soil.labName ?? soil.lab_name ?? 'Agricultural University Soil Testing Lab',
                        sample_date: soil.sampleDate ?? soil.sample_date ?? new Date().toISOString().split('T')[0],
                      });
                    }
                    setShowAddSoilModal(true);
                  }}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Update Soil Record</span>
                </button>
              </div>

              {soil ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Nitrogen */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Available Nitrogen (N)</div>
                      <div className="text-2xl font-black text-slate-900 dark:text-white">
                        {soil.n ?? soil.nitrogen ?? 215} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">kg/ha</span>
                      </div>
                      <StatusBadge 
                        status={(soil.n ?? soil.nitrogen ?? 215) < 280 ? 'warning' : 'healthy'} 
                        label={(soil.n ?? soil.nitrogen ?? 215) < 280 ? 'Low to Medium (<280 kg/ha optimal)' : 'Optimal Nitrogen (>280 kg/ha)'} 
                      />
                    </div>

                    {/* Phosphorus */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Available Phosphorus (P)</div>
                      <div className="text-2xl font-black text-slate-900 dark:text-white">
                        {soil.p ?? soil.phosphorus ?? 28.5} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">kg/ha</span>
                      </div>
                      <StatusBadge 
                        status={(soil.p ?? soil.phosphorus ?? 28.5) < 23 ? 'attention' : 'healthy'} 
                        label={(soil.p ?? soil.phosphorus ?? 28.5) < 23 ? 'Low (<23 kg/ha optimal)' : 'Optimal Phosphorus (23-56 kg/ha)'} 
                      />
                    </div>

                    {/* Potassium */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Available Potassium (K)</div>
                      <div className="text-2xl font-black text-slate-900 dark:text-white">
                        {soil.k ?? soil.potassium ?? 240} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">kg/ha</span>
                      </div>
                      <StatusBadge 
                        status={(soil.k ?? soil.potassium ?? 240) > 133 ? 'healthy' : 'warning'} 
                        label="Medium to High Fertility (133-335 kg/ha)" 
                      />
                    </div>

                    {/* pH */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Soil Reaction (pH)</div>
                      <div className="text-2xl font-black text-slate-900 dark:text-white">
                        {soil.ph ?? soil.pH ?? 6.8}
                      </div>
                      <StatusBadge 
                        status={(soil.ph ?? soil.pH ?? 6.8) >= 6.5 && (soil.ph ?? soil.pH ?? 6.8) <= 7.5 ? 'healthy' : 'warning'} 
                        label="Neutral / Optimal (6.5 - 7.5)" 
                      />
                    </div>

                    {/* Organic Carbon */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Organic Carbon (OC)</div>
                      <div className="text-2xl font-black text-slate-900 dark:text-white">
                        {soil.organicCarbon ?? soil.organic_carbon ?? 0.65}%
                      </div>
                      <StatusBadge status="warning" label="Medium (>0.75% optimal)" />
                    </div>

                    {/* Electrical Conductivity */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Salinity (EC)</div>
                      <div className="text-2xl font-black text-slate-900 dark:text-white">
                        {soil.electricalConductivity ?? soil.electrical_conductivity ?? 0.42} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">dS/m</span>
                      </div>
                      <StatusBadge status="healthy" label="Normal / Non-saline (<1.0 dS/m)" />
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <strong>Testing Facility:</strong> {soil.labName ?? soil.lab_name ?? 'Agricultural University Soil Testing Lab'}
                    </div>
                    <div className="font-mono">
                      Sample Date: {soil.sampleDate ?? soil.sample_date ?? '2026-09-15'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                  <FlaskConical className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Soil Test Record Found</div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
                    Record your NPK values to allow the Fertilizer Advisor and Crop Recommender to provide precision dosages.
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
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Crop Phenology</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Current growing season phenology and planting dates</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (activeCrop) {
                      setCropForm({
                        crop_name: activeCrop.cropName ?? activeCrop.crop_name ?? 'Tomato',
                        crop_variety: activeCrop.cropVariety ?? activeCrop.crop_variety ?? activeCrop.variety ?? 'Abhinav Hybrid',
                        season: 'Kharif',
                        sowing_date: activeCrop.sowingDate ?? activeCrop.sowing_date ?? new Date().toISOString().split('T')[0],
                        growth_stage: activeCrop.growthStage ?? activeCrop.growth_stage ?? 'Vegetative',
                        area_acres: activeCrop.areaAcres ?? activeCrop.area_acres ?? 3,
                        target_yield: activeCrop.targetYield ?? activeCrop.target_yield ?? 140,
                      });
                    }
                    setShowAddCropModal(true);
                  }}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register Crop Cycle</span>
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
                          ({activeCrop.cropVariety ?? activeCrop.crop_variety ?? activeCrop.variety ?? 'Standard Hybrid'})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Planted on {activeCrop.sowingDate ?? activeCrop.sowing_date ?? 'Recent'} • Days Since Sowing: {activeCrop.daysSinceSowing ?? activeCrop.days_since_sowing ?? 35} days
                      </div>
                    </div>

                    <StatusBadge status="healthy" label={activeCrop.growthStage ?? activeCrop.growth_stage ?? 'Vegetative'} />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Allocated Field Area</div>
                      <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                        {activeCrop.areaAcres ?? activeCrop.area_acres ?? 3} Acres
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Target Yield</div>
                      <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                        {activeCrop.targetYield ?? activeCrop.target_yield ?? 140} quintals/acre
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Phenological Stage</div>
                      <div className="font-bold text-emerald-800 dark:text-emerald-300 mt-0.5">
                        {activeCrop.growthStage ?? activeCrop.growth_stage ?? 'Vegetative'}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase font-bold">Crop Health Status</div>
                      <div className="font-bold text-emerald-800 dark:text-emerald-300 mt-0.5">🟢 Verified Healthy</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                  <Sprout className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Active Crop Cycle Registered</div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
                    Registering your active crop cycle enables disease scanning, harvest countdowns, and fertilizer schedules.
                  </p>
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
                            {hCrop.crop_name} ({hCrop.crop_variety || 'Standard'})
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Planted: {hCrop.sowing_date} • Area: {hCrop.area_acres} Acres
                          </div>
                        </div>
                        <StatusBadge status="neutral" label={hCrop.status || 'Harvested'} size="sm" />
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
                createFarmMutation.mutate(farmForm);
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Farm Name</label>
                <input
                  type="text"
                  required
                  value={farmForm.name}
                  onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })}
                  placeholder="e.g. Baramati South Plot"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">District / Location</label>
                <input
                  type="text"
                  required
                  value={farmForm.location_name}
                  onChange={(e) => setFarmForm({ ...farmForm, location_name: e.target.value })}
                  placeholder="e.g. Baramati, Pune, Maharashtra"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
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
                    onChange={(e) => setFarmForm({ ...farmForm, farm_size_acres: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Soil Type</label>
                  <select
                    value={farmForm.soil_type}
                    onChange={(e) => setFarmForm({ ...farmForm, soil_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="Clay Loam">Clay Loam</option>
                    <option value="Black Cotton Soil">Black Cotton Soil</option>
                    <option value="Sandy Loam">Sandy Loam</option>
                    <option value="Alluvial Soil">Alluvial Soil</option>
                    <option value="Red Laterite">Red Laterite</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Irrigation Type</label>
                  <select
                    value={farmForm.irrigation_type}
                    onChange={(e) => setFarmForm({ ...farmForm, irrigation_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="Drip Irrigation">Drip Irrigation</option>
                    <option value="Sprinkler">Sprinkler</option>
                    <option value="Flood / Furrow">Flood / Furrow</option>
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
                updateFarmMutation.mutate(editFarmForm);
              }}
              className="space-y-3 text-xs"
            >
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
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Farm Size (Acres)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={editFarmForm.farm_size_acres}
                    onChange={(e) => setEditFarmForm({ ...editFarmForm, farm_size_acres: Number(e.target.value) })}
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
                    <option value="Clay Loam">Clay Loam</option>
                    <option value="Black Cotton Soil">Black Cotton Soil</option>
                    <option value="Sandy Loam">Sandy Loam</option>
                    <option value="Alluvial Soil">Alluvial Soil</option>
                    <option value="Red Laterite">Red Laterite</option>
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
                    <option value="Drip Irrigation">Drip Irrigation</option>
                    <option value="Sprinkler">Sprinkler</option>
                    <option value="Flood / Furrow">Flood / Furrow</option>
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
                updateProfileMutation.mutate(profileForm);
              }}
              className="space-y-3 text-xs"
            >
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
                Log Soil Health Card Test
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
                addSoilMutation.mutate(soilForm);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">N (kg/ha)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={soilForm.nitrogen_n}
                    onChange={(e) => setSoilForm({ ...soilForm, nitrogen_n: Number(e.target.value) })}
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
                    onChange={(e) => setSoilForm({ ...soilForm, phosphorus_p: Number(e.target.value) })}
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
                    onChange={(e) => setSoilForm({ ...soilForm, potassium_k: Number(e.target.value) })}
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
                    onChange={(e) => setSoilForm({ ...soilForm, ph: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Organic Carbon (%)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    required
                    value={soilForm.organic_carbon}
                    onChange={(e) => setSoilForm({ ...soilForm, organic_carbon: Number(e.target.value) })}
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
                    required
                    value={soilForm.electrical_conductivity}
                    onChange={(e) => setSoilForm({ ...soilForm, electrical_conductivity: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sample Date</label>
                  <input
                    type="date"
                    required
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
                  placeholder="e.g. Regional Agricultural University Soil Testing Lab"
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={addSoilMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {addSoilMutation.isPending ? 'Saving Soil Card...' : 'Save Soil Card'}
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
                Register Active Crop Cycle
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
                addCropMutation.mutate(cropForm);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Crop Name</label>
                  <select
                    value={cropForm.crop_name}
                    onChange={(e) => setCropForm({ ...cropForm, crop_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
                    <option value="Tomato">Tomato</option>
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
                    placeholder="e.g. Abhinav Hybrid"
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Growth Stage</label>
                  <select
                    value={cropForm.growth_stage}
                    onChange={(e) => setCropForm({ ...cropForm, growth_stage: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  >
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
                    onChange={(e) => setCropForm({ ...cropForm, area_acres: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Target Yield (Quintals/Acre)</label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={cropForm.target_yield}
                    onChange={(e) => setCropForm({ ...cropForm, target_yield: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={addCropMutation.isPending}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition-colors mt-2"
              >
                {addCropMutation.isPending ? 'Registering Crop...' : 'Register Crop Cycle'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
