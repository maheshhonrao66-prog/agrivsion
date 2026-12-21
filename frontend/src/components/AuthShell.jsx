import React from 'react';
import { Sprout, Camera, CloudSun, Store, Bot } from 'lucide-react';
import InstallAppButton from './InstallApp';

const FEATURES = [
  { icon: Camera, title: 'Crop health scans', text: 'Check a leaf for disease or identify an insect pest from a photo.' },
  { icon: CloudSun, title: 'Farm-level weather', text: '7-day forecast for your field location, with rain and ET₀.' },
  { icon: Store, title: 'Mandi prices', text: 'Recent APMC rates and price trend for your crop.' },
  { icon: Bot, title: 'Farmer assistant', text: 'Ask by text or voice in English, Hindi or Marathi.' },
];

/** Split-screen layout shared by the login and register pages. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-cream dark:bg-slate-950">
      {/* Brand panel */}
      <aside
        className="relative hidden lg:flex flex-col justify-between overflow-hidden p-12 text-white"
        style={{
          background:
            'radial-gradient(80% 60% at 100% 0%, rgba(142,193,163,0.30) 0%, transparent 60%), radial-gradient(70% 60% at 0% 100%, rgba(114,142,95,0.35) 0%, transparent 60%), linear-gradient(160deg, #1d4532 0%, #183a2b 50%, #0c2118 100%)',
        }}
      >
        <svg className="absolute -right-24 top-1/3 w-[520px] h-[520px] text-forest-300/10 pointer-events-none" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
          <path d="M40 170C40 90 90 40 170 30c-10 80-60 130-130 140Z" />
          <path d="M40 170 150 50M70 137l-4-38M95 110l-2-40M120 82l-1-30M70 137l38 2M95 110l40 0M120 82l32-2" />
        </svg>

        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-forest-300 to-forest-500 flex items-center justify-center ring-1 ring-white/20 shadow-lg shadow-black/20">
            <Sprout className="w-6 h-6 text-forest-950" strokeWidth={2.4} />
          </div>
          <div>
            <div className="font-display text-xl font-extrabold tracking-tight">AgriVision <span className="text-forest-300">AI</span></div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-forest-200/60 font-semibold">Farm intelligence</div>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight">
            Decisions for your field, <span className="text-forest-300">based on your data.</span>
          </h2>
          <p className="mt-4 text-forest-100/75 leading-relaxed">
            Soil tests, local weather, crop stage and market prices in one place, with clear reasons behind every recommendation.
          </p>

          <ul className="mt-10 space-y-5">
            {FEATURES.map(({ icon: Icon, title: t, text }) => (
              <li key={t} className="flex gap-4">
                <div className="w-10 h-10 rounded-xl bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-forest-200" />
                </div>
                <div>
                  <div className="font-semibold">{t}</div>
                  <div className="text-sm text-forest-100/65">{text}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-forest-200/50">
          Recommendations are guidance. Confirm pesticide and dose decisions with your local agriculture officer.
        </p>
      </aside>

      {/* Form panel */}
      <main className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-[420px] animate-fade-up">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-forest-600 to-forest-800 flex items-center justify-center text-white shadow-md">
              <Sprout className="w-5 h-5" />
            </div>
            <div className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              AgriVision <span className="text-forest-600">AI</span>
            </div>
          </div>

          <h1 className="text-[28px] font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}

          <div className="mt-8">{children}</div>

          {footer && <div className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">{footer}</div>}

          <InstallAppButton variant="full" className="mt-6" />

        </div>
      </main>
    </div>
  );
}
