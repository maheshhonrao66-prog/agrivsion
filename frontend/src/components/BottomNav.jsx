import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, MapPin, Camera, Bot, Calendar } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

function Tab({ to, icon: Icon, label, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors ${
          isActive
            ? 'text-forest-700 dark:text-forest-300'
            : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
              isActive ? 'bg-forest-100 dark:bg-forest-900/60' : ''
            }`}
          >
            <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.4 : 2} />
          </span>
          <span className={`text-[10px] tracking-tight ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function BottomNav() {
  const { t } = useLanguage();

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 glass-panel !border-x-0 !border-b-0 px-2 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      aria-label="Quick navigation"
    >
      <div className="flex items-end max-w-md mx-auto">
        <Tab to="/" end icon={LayoutDashboard} label={t('navHome')} />
        <Tab to="/farms" icon={MapPin} label={t('navMyFarm')} />

        {/* Primary action: scan a crop */}
        <div className="flex flex-1 justify-center">
          <NavLink
            to="/crop-health/scan"
            title="Scan crop"
            className={({ isActive }) =>
              `-mt-6 w-14 h-14 rounded-2xl flex flex-col items-center justify-center text-white shadow-lift ring-4 ring-cream dark:ring-slate-950 transition-transform active:scale-95 bg-gradient-to-br ${
                isActive ? 'from-forest-700 to-forest-900' : 'from-forest-500 to-forest-700'
              }`
            }
          >
            <Camera className="w-5 h-5" />
            <span className="text-[9px] font-bold uppercase tracking-wide mt-0.5">Scan</span>
          </NavLink>
        </div>

        <Tab to="/assistant" icon={Bot} label={t('navAssistant')} />
        <Tab to="/calendar" icon={Calendar} label={t('navCalendar')} />
      </div>
    </nav>
  );
}
