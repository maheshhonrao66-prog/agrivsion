import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, MapPin, Sprout, ShieldAlert, 
  TrendingUp, Store, Bot, Calendar, FileText, 
  Settings, ChevronDown, ChevronRight, Camera, 
  FlaskConical, Clock, Calculator, BarChart3, 
  Bug, Leaf, HeartPulse, Sparkles, ShieldCheck, CloudSun
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useFarm } from '../context/FarmContext';
import { useAuth } from '../context/AuthContext';

/**
 * Sidebar - Professional Precision AgriTech Navigation
 * Clean enterprise sidebar with collapsible product suites and Lucide outline icons.
 */
export default function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { t } = useLanguage();
  const { selectedFarm } = useFarm();
  const location = useLocation();

  // Collapsible sections state (auto-expanded if current route is within that group)
  const isCropIntel = location.pathname.includes('/crop-intelligence') || location.pathname.includes('/crop-planning') || location.pathname.includes('/fertilizer-guide');
  const isCropHealth = location.pathname.includes('/crop-health') || location.pathname === '/scan';
  const isProduction = location.pathname.includes('/production') || location.pathname.includes('/expected-yield') || location.pathname.includes('/harvest-time');
  const isMarket = location.pathname.includes('/market') || location.pathname.includes('/market-prices') || location.pathname.includes('/profit-calculator');

  const [openGroups, setOpenGroups] = useState({
    cropIntel: true,
    cropHealth: true,
    production: isProduction,
    market: isMarket,
  });

  const toggleGroup = (key) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const navGroups = [
    {
      type: 'single',
      name: 'Overview',
      path: '/',
      icon: LayoutDashboard,
    },
    {
      type: 'single',
      name: 'Weather Forecast',
      path: '/weather',
      icon: CloudSun,
      pill: '7-Day Live',
    },
    {
      type: 'single',
      name: 'My Farms',
      path: '/farms',
      icon: MapPin,
      badge: selectedFarm?.total_area_acres ? `${selectedFarm.total_area_acres} ac` : null,
    },
    {
      type: 'group',
      key: 'cropIntel',
      title: 'Crop Intelligence',
      icon: Sprout,
      items: [
        { name: 'Crop Recommendation', path: '/crop-intelligence/crop-recommendation', icon: Sprout },
        { name: 'Fertilizer Advisor', path: '/crop-intelligence/fertilizer', icon: FlaskConical },
      ],
    },
    {
      type: 'group',
      key: 'cropHealth',
      title: 'Crop Health',
      icon: ShieldAlert,
      items: [
        { name: 'Unified Crop Scan', path: '/crop-health/scan', icon: Camera, highlight: true },
        { name: 'Disease Detection', path: '/crop-health/disease', icon: HeartPulse },
        { name: 'Pest Detection', path: '/crop-health/pest', icon: Bug },
        { name: 'Weed Detection', path: '/crop-health/weed', icon: Leaf },
      ],
    },
    {
      type: 'group',
      key: 'production',
      title: 'Production',
      icon: TrendingUp,
      items: [
        { name: 'Yield Prediction', path: '/production/yield', icon: BarChart3 },
        { name: 'Harvest Window', path: '/production/harvest', icon: Clock },
      ],
    },
    {
      type: 'group',
      key: 'market',
      title: 'Market & Finance',
      icon: Store,
      items: [
        { name: 'Mandi Rates & Forecast', path: '/market/prices', icon: Store },
        { name: 'Profit & Cost Analysis', path: '/market/profit', icon: Calculator },
      ],
    },
    {
      type: 'divider',
    },
    {
      type: 'single',
      name: 'AI Farm Assistant',
      path: '/assistant',
      icon: Bot,
      pill: 'Copilot',
    },
    {
      type: 'single',
      name: 'Farm Calendar',
      path: '/calendar',
      icon: Calendar,
    },
    {
      type: 'single',
      name: 'Reports & Audits',
      path: '/reports',
      icon: FileText,
    },
    {
      type: 'single',
      name: 'Settings',
      path: '/settings',
      icon: Settings,
    },
    ...(isAdmin ? [{
      type: 'single',
      name: 'Admin & ML Registry',
      path: '/admin',
      icon: ShieldCheck,
      pill: 'Telemetry',
    }] : []),
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-14 bottom-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 overflow-y-auto transform transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-3 space-y-1">
          {navGroups.map((entry, idx) => {
            if (entry.type === 'divider') {
              return <div key={idx} className="my-2 border-t border-slate-100 dark:border-slate-800" />;
            }

            if (entry.type === 'single') {
              const Icon = entry.icon;
              return (
                <NavLink
                  key={entry.path}
                  to={entry.path}
                  onClick={() => {
                    if (window.innerWidth < 1024) onClose();
                  }}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300" />
                    <span className="truncate">{entry.name}</span>
                  </div>

                  {entry.badge && (
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded">
                      {entry.badge}
                    </span>
                  )}
                  {entry.pill && (
                    <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded-full border border-emerald-200/50 dark:border-emerald-800/50">
                      {entry.pill}
                    </span>
                  )}
                </NavLink>
              );
            }

            if (entry.type === 'group') {
              const GroupIcon = entry.icon;
              const isGroupOpen = openGroups[entry.key];

              return (
                <div key={entry.key} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup(entry.key)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <GroupIcon className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      <span>{entry.title}</span>
                    </div>
                    {isGroupOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    )}
                  </button>

                  {isGroupOpen && (
                    <div className="pl-6 space-y-0.5">
                      {entry.items.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <NavLink
                            key={sub.path}
                            to={sub.path}
                            onClick={() => {
                              if (window.innerWidth < 1024) onClose();
                            }}
                            className={({ isActive }) =>
                              `flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors ${
                                isActive
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-400 font-semibold'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`
                            }
                          >
                            <div className="flex items-center gap-2 truncate">
                              <SubIcon className="w-3.5 h-3.5 shrink-0 opacity-70" />
                              <span className="truncate">{sub.name}</span>
                            </div>

                            {sub.highlight && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            )}
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>

        {/* Bottom context footer */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 mt-4 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
            Active Context
          </div>
          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {selectedFarm?.name || 'Default Farm'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {selectedFarm?.location_name || 'Agro-climatic zone'}
          </div>
        </div>
      </aside>
    </>
  );
}
