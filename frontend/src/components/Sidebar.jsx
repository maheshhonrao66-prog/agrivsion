import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, MapPin, Sprout, ShieldAlert,
  TrendingUp, Store, Bot, Calendar, FileText,
  Settings, ChevronDown, Camera,
  FlaskConical, Clock, Calculator, BarChart3,
  Bug, Leaf, HeartPulse, ShieldCheck, CloudSun, X, Plus,
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useAuth } from '../context/AuthContext';

/**
 * Sidebar: full-height forest-green navigation rail.
 * Desktop: fixed on the left. Mobile: slide-in drawer.
 */
export default function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { selectedFarm } = useFarm();
  const location = useLocation();
  const path = location.pathname;

  const routeGroup = (() => {
    if (path.includes('/crop-intelligence') || path.includes('/crop-planning') || path.includes('/fertilizer')) return 'cropIntel';
    if (path.includes('/crop-health') || path === '/scan') return 'cropHealth';
    if (path.includes('/production') || path.includes('/expected-yield') || path.includes('/harvest')) return 'production';
    if (path.includes('/market') || path.includes('/profit')) return 'market';
    return null;
  })();

  const [openGroups, setOpenGroups] = useState({
    cropIntel: true,
    cropHealth: true,
    production: routeGroup === 'production',
    market: routeGroup === 'market',
  });

  // Make sure the group containing the current page is expanded.
  useEffect(() => {
    if (routeGroup) setOpenGroups((prev) => (prev[routeGroup] ? prev : { ...prev, [routeGroup]: true }));
  }, [routeGroup]);

  // Close the mobile drawer with Escape.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const toggleGroup = (key) => setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  const closeOnMobile = () => { if (window.innerWidth < 1024) onClose(); };

  const sections = [
    {
      label: 'Workspace',
      entries: [
        { type: 'single', name: 'Overview', path: '/', icon: LayoutDashboard, end: true },
        { type: 'single', name: 'Weather Forecast', path: '/weather', icon: CloudSun },
        {
          type: 'single',
          name: 'My Farms',
          path: '/farms',
          icon: MapPin,
          badge: selectedFarm?.total_area_acres ? `${selectedFarm.total_area_acres} ac` : null,
        },
      ],
    },
    {
      label: 'Intelligence',
      entries: [
        {
          type: 'group', key: 'cropIntel', title: 'Crop Intelligence', icon: Sprout,
          items: [
            { name: 'Crop Recommendation', path: '/crop-intelligence/crop-recommendation', icon: Sprout },
            { name: 'Fertilizer Advisor', path: '/crop-intelligence/fertilizer', icon: FlaskConical },
          ],
        },
        {
          type: 'group', key: 'cropHealth', title: 'Crop Health', icon: ShieldAlert,
          items: [
            { name: 'Unified Crop Scan', path: '/crop-health/scan', icon: Camera, highlight: true },
            { name: 'Disease Detection', path: '/crop-health/disease', icon: HeartPulse },
            { name: 'Pest Identification', path: '/crop-health/pest', icon: Bug },
            { name: 'Weed Detection', path: '/crop-health/weed', icon: Leaf },
          ],
        },
        {
          type: 'group', key: 'production', title: 'Production', icon: TrendingUp,
          items: [
            { name: 'Yield Prediction', path: '/production/yield', icon: BarChart3 },
            { name: 'Harvest Window', path: '/production/harvest', icon: Clock },
          ],
        },
        {
          type: 'group', key: 'market', title: 'Market & Finance', icon: Store,
          items: [
            { name: 'Mandi Prices', path: '/market/prices', icon: Store },
            { name: 'Profit Analysis', path: '/market/profit', icon: Calculator },
          ],
        },
      ],
    },
    {
      label: 'Tools',
      entries: [
        { type: 'single', name: 'AI Farmer Assistant', path: '/assistant', icon: Bot, pill: 'AI' },
        { type: 'single', name: 'Farm Calendar', path: '/calendar', icon: Calendar },
        { type: 'single', name: 'Reports', path: '/reports', icon: FileText },
        { type: 'single', name: 'Settings', path: '/settings', icon: Settings },
        ...(isAdmin ? [{ type: 'single', name: 'Admin & Models', path: '/admin', icon: ShieldCheck }] : []),
      ],
    },
  ];

  const renderSingle = (entry) => {
    const Icon = entry.icon;
    return (
      <NavLink
        key={entry.path}
        to={entry.path}
        end={entry.end}
        onClick={closeOnMobile}
        className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0 opacity-90" />
        <span className="truncate flex-1">{entry.name}</span>
        {entry.badge && (
          <span className="text-[10px] font-mono text-forest-200/80 bg-white/[0.08] px-1.5 py-0.5 rounded-md">
            {entry.badge}
          </span>
        )}
        {entry.pill && (
          <span className="text-[10px] font-bold text-forest-950 bg-forest-300 px-1.5 py-0.5 rounded-md">
            {entry.pill}
          </span>
        )}
      </NavLink>
    );
  };

  const renderGroup = (entry) => {
    const GroupIcon = entry.icon;
    const open = openGroups[entry.key];
    const groupActive = routeGroup === entry.key;
    return (
      <div key={entry.key}>
        <button
          type="button"
          onClick={() => toggleGroup(entry.key)}
          aria-expanded={open}
          className={`nav-link w-full ${groupActive ? 'text-white' : ''}`}
        >
          <GroupIcon className="w-[18px] h-[18px] shrink-0 opacity-90" />
          <span className="flex-1 text-left truncate">{entry.title}</span>
          <ChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
        </button>

        <div
          className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        >
          <div className="overflow-hidden">
            <div className="ml-[21px] pl-3 border-l border-white/10 mt-0.5 mb-1 space-y-0.5">
              {entry.items.map((sub) => {
                const SubIcon = sub.icon;
                return (
                  <NavLink
                    key={sub.path}
                    to={sub.path}
                    onClick={closeOnMobile}
                    tabIndex={open ? 0 : -1}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
                        isActive
                          ? 'bg-forest-300/15 text-white font-semibold'
                          : 'text-forest-100/65 hover:text-white hover:bg-white/[0.05]'
                      }`
                    }
                  >
                    <SubIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="truncate flex-1">{sub.name}</span>
                    {sub.highlight && <span className="w-1.5 h-1.5 rounded-full bg-forest-300 shrink-0" />}
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-50 bg-forest-950/50 backdrop-blur-sm lg:hidden animate-fade-in"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[272px] flex flex-col text-forest-50 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:translate-x-0 ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
        style={{
          background:
            'radial-gradient(140% 60% at 0% 0%, rgba(94,161,124,0.18) 0%, transparent 60%), linear-gradient(180deg, #183a2b 0%, #102a1f 55%, #0c2118 100%)',
        }}
        aria-label="Main navigation"
      >
        {/* Brand */}
        <div className="h-16 shrink-0 flex items-center justify-between px-5">
          <Link to="/" onClick={closeOnMobile} className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-forest-300 to-forest-500 flex items-center justify-center shadow-lg shadow-black/20 ring-1 ring-white/20 group-hover:scale-105 transition-transform">
              <Sprout className="w-5 h-5 text-forest-950" strokeWidth={2.4} />
            </div>
            <div className="leading-none">
              <div className="font-display text-[15px] font-extrabold tracking-tight text-white">
                AgriVision<span className="text-forest-300"> AI</span>
              </div>
              <div className="text-[10px] text-forest-200/60 font-semibold tracking-[0.14em] uppercase mt-1">
                Farm intelligence
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-forest-100/70 hover:text-white hover:bg-white/10"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto scrollbar-dark px-3 pb-4">
          {sections.map((section) => (
            <div key={section.label} className="mt-4 first:mt-1">
              <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-forest-200/40">
                {section.label}
              </div>
              <div className="space-y-0.5">
                {section.entries.map((entry) => (entry.type === 'group' ? renderGroup(entry) : renderSingle(entry)))}
              </div>
            </div>
          ))}
        </nav>

        {/* Active farm context: only real data, never a placeholder farm */}
        <div className="shrink-0 p-3">
          {selectedFarm ? (
            <Link
              to="/farms"
              onClick={closeOnMobile}
              className="block rounded-xl bg-white/[0.06] hover:bg-white/[0.1] ring-1 ring-white/10 p-3 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-forest-300/20 text-forest-200 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-forest-200/50">Active farm</div>
                  <div className="text-[13px] font-semibold text-white truncate">{selectedFarm.name}</div>
                  {selectedFarm.location_name && (
                    <div className="text-[11px] text-forest-100/60 truncate">{selectedFarm.location_name}</div>
                  )}
                </div>
              </div>
            </Link>
          ) : (
            <Link
              to="/farms"
              onClick={closeOnMobile}
              className="flex items-center gap-2.5 rounded-xl border border-dashed border-white/20 hover:border-forest-300/60 hover:bg-white/[0.04] p-3 text-[12.5px] text-forest-100/75 hover:text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add your first farm</span>
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}
