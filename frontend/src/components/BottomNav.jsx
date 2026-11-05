import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, MapPin, Camera, Bot, Calendar } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function BottomNav() {
  const { t } = useLanguage();

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 px-3 py-1.5 shadow-lg transition-colors">
      <div className="flex items-center justify-around relative max-w-md mx-auto">
        {/* 1. Overview */}
        <NavLink
          to="/"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
              isActive ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`
          }
        >
          <LayoutDashboard className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t('navHome')}</span>
        </NavLink>

        {/* 2. My Farms */}
        <NavLink
          to="/farms"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
              isActive ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`
          }
        >
          <MapPin className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t('navMyFarm')}</span>
        </NavLink>

        {/* 3. Center Prominent Scan Button */}
        <div className="relative -top-4">
          <NavLink
            to="/crop-health/scan"
            className={({ isActive }) =>
              `w-12 h-12 rounded-xl flex flex-col items-center justify-center shadow-md transition-transform active:scale-95 ${
                isActive
                  ? 'bg-emerald-800 text-white ring-4 ring-emerald-100 dark:ring-emerald-950 shadow-emerald-800/30'
                  : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/30 ring-4 ring-white dark:ring-slate-900'
              }`
            }
            title="Scan Crop"
          >
            <Camera className="w-5 h-5" />
            <span className="text-[8px] font-extrabold uppercase mt-0.5">Scan</span>
          </NavLink>
        </div>

        {/* 4. AI Assistant */}
        <NavLink
          to="/assistant"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
              isActive ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`
          }
        >
          <Bot className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t('navAssistant')}</span>
        </NavLink>

        {/* 5. Calendar */}
        <NavLink
          to="/calendar"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
              isActive ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`
          }
        >
          <Calendar className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t('navCalendar')}</span>
        </NavLink>
      </div>
    </div>
  );
}
