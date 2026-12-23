import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FarmProvider } from './context/FarmContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import LoadingSpinner from './components/LoadingSpinner';
import ServerWakeBanner from './components/ServerWakeBanner';

// Enterprise Precision Ag Pages
import Dashboard from './pages/Dashboard';
import MyFarms from './pages/MyFarms';
import CropRecommendation from './pages/CropRecommendation';
import FertilizerAdvisor from './pages/FertilizerAdvisor';
import UniversalCropScan from './pages/UniversalCropScan';
import DiseaseDetection from './pages/DiseaseDetection';
import PestDetection from './pages/PestDetection';
import WeedDetection from './pages/WeedDetection';
import YieldPrediction from './pages/YieldPrediction';
import HarvestPrediction from './pages/HarvestPrediction';
import MarketPrices from './pages/MarketPrices';
import WeatherForecast from './pages/WeatherForecast';
import ProfitAnalysis from './pages/ProfitAnalysis';
import FarmerAssistant from './pages/FarmerAssistant';
import FarmingCalendar from './pages/FarmingCalendar';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import AdminDashboard from './pages/AdminDashboard';
import Login from './pages/Auth/Login';
import Register from './pages/Auth/Register';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000,
    },
  },
});

function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <LoadingSpinner message="Loading AgriVision…" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function AdminRoute({ children }) {
  const { user } = useAuth();
  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  return children;
}

function PublicRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <LoadingSpinner message="Loading AgriVision AI..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <FarmProvider>
              <ServerWakeBanner />
              <BrowserRouter>
              <Routes>
                {/* Public Auth Routes */}
                <Route
                  path="/login"
                  element={
                    <PublicRoute>
                      <Login />
                    </PublicRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicRoute>
                      <Register />
                    </PublicRoute>
                  }
                />

                {/* Protected Application Routes wrapped in Enterprise Layout */}
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <Layout />
                    </ProtectedRoute>
                  }
                >
                  {/* Overview */}
                  <Route index element={<Dashboard />} />
                  <Route path="dashboard" element={<Navigate to="/" replace />} />
                  <Route path="weather" element={<WeatherForecast />} />
                  <Route path="weather-forecast" element={<Navigate to="/weather" replace />} />

                  {/* My Farms Workspace */}
                  <Route path="farms" element={<MyFarms />} />
                  <Route path="my-farm" element={<MyFarms />} />
                  <Route path="farm-profile" element={<Navigate to="/farms" replace />} />

                  {/* Crop Intelligence Suite */}
                  <Route path="crop-intelligence">
                    <Route path="crop-recommendation" element={<CropRecommendation />} />
                    <Route path="crop-planning" element={<CropRecommendation />} />
                    <Route path="fertilizer" element={<FertilizerAdvisor />} />
                    <Route path="fertilizer-guide" element={<FertilizerAdvisor />} />
                    <Route path="fertilizer-advisor" element={<FertilizerAdvisor />} />
                  </Route>
                  <Route path="crop-planning" element={<Navigate to="/crop-intelligence/crop-recommendation" replace />} />
                  <Route path="crop-recommendation" element={<Navigate to="/crop-intelligence/crop-recommendation" replace />} />
                  <Route path="fertilizer-guide" element={<Navigate to="/crop-intelligence/fertilizer" replace />} />
                  <Route path="fertilizer-advisor" element={<Navigate to="/crop-intelligence/fertilizer" replace />} />

                  {/* Crop Health Suite */}
                  <Route path="crop-health">
                    <Route path="scan" element={<UniversalCropScan />} />
                    <Route path="disease" element={<DiseaseDetection />} />
                    <Route path="disease-detection" element={<DiseaseDetection />} />
                    <Route path="pest" element={<PestDetection />} />
                    <Route path="pest-detection" element={<PestDetection />} />
                    <Route path="weed" element={<WeedDetection />} />
                    <Route path="weed-detection" element={<WeedDetection />} />
                  </Route>
                  <Route path="scan" element={<Navigate to="/crop-health/scan" replace />} />
                  <Route path="disease-detection" element={<Navigate to="/crop-health/disease" replace />} />
                  <Route path="pest-detection" element={<Navigate to="/crop-health/pest" replace />} />
                  <Route path="weed-detection" element={<Navigate to="/crop-health/weed" replace />} />

                  {/* Production Intelligence Suite */}
                  <Route path="production">
                    <Route path="yield" element={<YieldPrediction />} />
                    <Route path="expected-yield" element={<YieldPrediction />} />
                    <Route path="yield-prediction" element={<YieldPrediction />} />
                    <Route path="harvest" element={<HarvestPrediction />} />
                    <Route path="harvest-time" element={<HarvestPrediction />} />
                    <Route path="harvest-prediction" element={<HarvestPrediction />} />
                  </Route>
                  <Route path="expected-yield" element={<Navigate to="/production/yield" replace />} />
                  <Route path="yield-prediction" element={<Navigate to="/production/yield" replace />} />
                  <Route path="harvest-time" element={<Navigate to="/production/harvest" replace />} />
                  <Route path="harvest-prediction" element={<Navigate to="/production/harvest" replace />} />

                  {/* Market & Finance Suite */}
                  <Route path="market">
                    <Route path="prices" element={<MarketPrices />} />
                    <Route path="market-prices" element={<MarketPrices />} />
                    <Route path="market-price" element={<MarketPrices />} />
                    <Route path="profit" element={<ProfitAnalysis />} />
                    <Route path="profit-calculator" element={<ProfitAnalysis />} />
                    <Route path="profit-analysis" element={<ProfitAnalysis />} />
                  </Route>
                  <Route path="market-prices" element={<Navigate to="/market/prices" replace />} />
                  <Route path="market-price" element={<Navigate to="/market/prices" replace />} />
                  <Route path="profit-calculator" element={<Navigate to="/market/profit" replace />} />
                  <Route path="profit-analysis" element={<Navigate to="/market/profit" replace />} />

                  {/* AI Assistant, Calendar, Reports, Settings */}
                  <Route path="assistant" element={<FarmerAssistant />} />
                  <Route path="calendar" element={<FarmingCalendar />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
                  <Route path="admin/models" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
                </Route>

                {/* Catch-all fallback to dashboard */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </FarmProvider>
        </AuthProvider>
      </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
