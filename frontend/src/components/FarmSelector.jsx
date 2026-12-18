import React, { useState, useRef, useEffect } from 'react';
import { useFarm } from '../context/FarmContext';
import { MapPin, ChevronDown, Check, Plus, Sprout, Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * FarmSelector - Enterprise Header Farm Switcher
 * Clearly anchors all precision agriculture calculations to the active farm context.
 */
export default function FarmSelector() {
  const { farms, selectedFarmId, setSelectedFarmId, selectedFarm, farmContext } = useFarm();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeCrop = farmContext?.activeCrop;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
      >
        <div className="w-7 h-7 rounded-md bg-emerald-700 text-white flex items-center justify-center shrink-0 text-xs font-bold shadow-xs">
          {selectedFarm?.name?.slice(0, 1) || 'F'}
        </div>

        <div className="min-w-0 max-w-[140px] sm:max-w-[200px]">
          <div className="text-xs font-bold text-slate-900 dark:text-white truncate leading-none">
            {selectedFarm?.name || 'Select Farm'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5 flex items-center gap-1">
            <span className="truncate">{selectedFarm?.location_name || 'No location set'}</span>
            {(selectedFarm?.farm_size_acres || selectedFarm?.total_area_acres) && (
              <span className="text-slate-400 dark:text-slate-500 font-mono">• {selectedFarm.farm_size_acres || selectedFarm.total_area_acres} ac</span>
            )}
          </div>
        </div>

        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 ml-1" />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 w-72 bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>SWITCH ACTIVE FARM</span>
            <span className="font-mono">{farms.length} Registered</span>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-1">
            {farms.map((farm) => {
              const isSelected = farm.id === selectedFarmId;
              const farmAcres = farm.farm_size_acres ?? farm.total_area_acres ?? null;
              return (
                <button
                  key={farm.id}
                  type="button"
                  onClick={() => {
                    setSelectedFarmId(farm.id);
                    setIsOpen(false);
                  }}
                  className={`w-full p-2.5 rounded-lg text-left flex items-start justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-300 font-semibold'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate flex items-center gap-1.5">
                      <span>{farm.name}</span>
                      {isSelected && (
                        <span className="text-[10px] font-medium bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.2 rounded">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                      <span className="truncate">{farm.location_name}</span>
                      <span className="font-mono">{farmAcres != null ? ` Acres` : 'Area not set'}</span>
                    </div>
                  </div>

                  {isSelected && <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>

          <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/farms');
              }}
              className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-dashed border-emerald-300 dark:border-emerald-700/60 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Manage & Add Farms</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
