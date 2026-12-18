import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { farmService } from '../services/api';
import { useAuth } from './AuthContext';

const FarmContext = createContext(null);

export function FarmProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [farms, setFarms] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState(() => localStorage.getItem('agrivision_selected_farm') || '');
  const [farmContext, setFarmContext] = useState(null);
  const [isLoadingFarms, setIsLoadingFarms] = useState(false);
  const [isLoadingContext, setIsLoadingContext] = useState(false);
  const [error, setError] = useState(null);
  const selectedRef = useRef(selectedFarmId);
  selectedRef.current = selectedFarmId;

  // Fetch all farms belonging to farmer
  const fetchFarms = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingFarms(true);
    setError(null);
    try {
      const res = await farmService.getFarms();
      if (res.success) {
        setFarms(res.farms);
        if (res.farms.length > 0) {
          // If no farm selected or currently selected farm is not in list, select first
          const current = selectedRef.current;
          const currentValid = res.farms.some(f => f.id === current);
          if (!current || !currentValid) {
            const firstId = res.farms[0].id;
            setSelectedFarmId(firstId);
            localStorage.setItem('agrivision_selected_farm', firstId);
          }
        } else {
          setSelectedFarmId('');
          localStorage.removeItem('agrivision_selected_farm');
          setFarmContext(null);
        }
      }
    } catch (err) {
      console.error('Error fetching farms:', err);
      setError(err.message);
    } finally {
      setIsLoadingFarms(false);
    }
  }, [isAuthenticated]);

  // Fetch full aggregated context for the selected farm
  const fetchContext = useCallback(async (farmId) => {
    if (!farmId || !isAuthenticated) return;
    setIsLoadingContext(true);
    try {
      const res = await farmService.getFarmContext(farmId);
      if (res.success && selectedRef.current === farmId) {
        setFarmContext(res.farmContext);
      }
    } catch (err) {
      console.error('Error fetching farm context:', err);
      if (selectedRef.current === farmId) setFarmContext(null);
    } finally {
      setIsLoadingContext(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchFarms();
    } else {
      setFarms([]);
      setSelectedFarmId('');
      setFarmContext(null);
    }
  }, [isAuthenticated, fetchFarms]);

  useEffect(() => {
    setFarmContext(null);
    if (selectedFarmId) {
      fetchContext(selectedFarmId);
    }
  }, [selectedFarmId, fetchContext]);

  const selectFarm = (farmId) => {
    setSelectedFarmId(farmId);
    localStorage.setItem('agrivision_selected_farm', farmId);
  };

  const selectedFarm = farms.find(f => f.id === selectedFarmId) || null;

  const value = {
    farms,
    selectedFarmId,
    selectedFarm,
    farmContext,
    isLoadingFarms,
    isLoadingContext,
    error,
    selectFarm,
    setSelectedFarmId: selectFarm,
    refetchFarms: fetchFarms,
    refetchContext: () => fetchContext(selectedFarmId),
  };

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm() {
  const context = useContext(FarmContext);
  if (!context) {
    throw new Error('useFarm must be used within a FarmProvider');
  }
  return context;
}
