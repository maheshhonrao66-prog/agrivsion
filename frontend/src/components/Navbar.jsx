import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sprout, Menu, LogOut, ChevronDown, Mic, Sun, Moon, MapPin, Settings as SettingsIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FarmSelector from './FarmSelector';
import LanguageSelector from './LanguageSelector';
import NotificationPopover from './NotificationPopover';
import InstallAppButton from './InstallApp';

// Section / page label for the current route (display only).
const ROUTE_LABELS = [
  ['/crop-intelligence/crop', ['Crop Intelligence', 'Crop Recommendation']],
  ['/crop-intelligence/fert', ['Crop Intelligence', 'Fertilizer Advisor']],
  ['/crop-health/scan', ['Crop Health', 'Unified Crop Scan']],
  ['/crop-health/disease', ['Crop Health', 'Disease Detection']],
  ['/crop-health/pest', ['Crop Health', 'Pest Identification']],
  ['/crop-health/weed', ['Crop Health', 'Weed Detection']],
  ['/production/yield', ['Production', 'Yield Prediction']],
  ['/production/expected', ['Production', 'Yield Prediction']],
  ['/production/harvest', ['Production', 'Harvest Window']],
  ['/market/profit', ['Market & Finance', 'Profit Analysis']],
  ['/market', ['Market & Finance', 'Mandi Prices']],
  ['/weather', ['Workspace', 'Weather Forecast']],
  ['/farms', ['Workspace', 'My Farms']],
  ['/my-farm', ['Workspace', 'My Farms']],
  ['/assistant', ['Tools', 'AI Farmer Assistant']],
  ['/calendar', ['Tools', 'Farm Calendar']],
  ['/reports', ['Tools', 'Reports']],
  ['/settings', ['Tools', 'Settings']],
  ['/admin', ['Admin', 'Models & Telemetry']],
];

function labelFor(pathname) {
  if (pathname === '/') return ['Workspace', 'Overview'];
  const hit = ROUTE_LABELS.find(([prefix]) => pathname.startsWith(prefix));
  return hit ? hit[1] : ['AgriVision', ''];
}

export default function Navbar({ onMenuToggle }) {
  const { user, logout } = useAuth();
  const { toggleTheme, isDark } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [section, page] = labelFor(location.pathname);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) setIsProfileOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setIsProfileOpen(false), [location.pathname]);

  const initials = (user?.full_name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  const iconBtn =
    'p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-forest-700 dark:hover:text-forest-300 hover:bg-forest-50 dark:hover:bg-slate-800 transition-colors';

  return (
    <header
      className={`sticky top-0 z-40 h-16 transition-[background-color,box-shadow,border-color] duration-200 border-b ${
        scrolled
          ? 'glass-panel !border-x-0 !border-t-0 shadow-sm'
          : 'bg-cream/80 dark:bg-slate-950/80 backdrop-blur border-transparent'
      }`}
    >
      <div className="h-full min-w-0 px-2.5 sm:px-6 lg:px-8 flex items-center gap-2 sm:gap-3">
        {/* Mobile: menu + brand */}
        <button
          type="button"
          onClick={onMenuToggle}
          className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <Link to="/" className="hidden sm:flex lg:hidden items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-forest-600 to-forest-800 flex items-center justify-center text-white shadow-sm">
            <Sprout className="w-[18px] h-[18px]" />
          </div>
        </Link>

        {/* Desktop: current location */}
        <div className="hidden lg:block min-w-0 shrink-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 leading-none">
            {section}
          </div>
          {page && (
            <div className="font-display text-[15px] font-bold text-slate-900 dark:text-white leading-tight mt-1 truncate">
              {page}
            </div>
          )}
        </div>

        {/* Farm selector */}
        <div className="flex-1 flex justify-center lg:justify-end min-w-0">
          <div className="w-full max-w-xs">
            <FarmSelector />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center sm:gap-1 shrink-0">
          <InstallAppButton className={iconBtn} />
          <button
            type="button"
            onClick={toggleTheme}
            className={iconBtn}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle dark mode"
          >
            {isDark ? <Sun className="w-[18px] h-[18px] text-amber-300" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>

          <Link to="/assistant" className={`${iconBtn} hidden sm:inline-flex`} title="Ask the AI Farmer Assistant">
            <Mic className="w-[18px] h-[18px]" />
          </Link>

          <NotificationPopover />
          <LanguageSelector />

          <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 mx-1.5 hidden sm:block" />

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen((v) => !v)}
              className="flex items-center gap-2 p-1 sm:pr-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-haspopup="menu"
              aria-expanded={isProfileOpen}
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sage-200 to-forest-200 dark:from-forest-800 dark:to-forest-900 text-forest-900 dark:text-forest-100 font-bold text-xs flex items-center justify-center">
                {initials}
              </div>
              <div className="hidden xl:block text-left leading-tight max-w-[140px]">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {user?.full_name || 'Farmer'}
                </div>
                <div className="text-[11px] text-slate-400 capitalize">{user?.role || 'farmer'}</div>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 hidden sm:block transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
            </button>

            {isProfileOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 surface !shadow-lift z-50 overflow-hidden animate-fade-up"
              >
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {user?.full_name || 'Farmer account'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{user?.email}</div>
                </div>
                <div className="p-1.5 text-sm">
                  <Link
                    to="/farms"
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <MapPin className="w-4 h-4 text-slate-400" /> My farms
                  </Link>
                  <Link
                    to="/settings"
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <SettingsIcon className="w-4 h-4 text-slate-400" /> Preferences
                  </Link>
                </div>
                <div className="p-1.5 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="w-4 h-4" /> Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
