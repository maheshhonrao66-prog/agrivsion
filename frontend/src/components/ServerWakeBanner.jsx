import React, { useEffect, useState } from 'react';

/**
 * The free cloud servers (backend and ML service) sleep after ~15 idle minutes and take
 * about a minute to start again. On page load this pings /api/health (which also wakes the
 * ML service) until both answer, and shows a small banner only if that takes a while.
 */
const envApiUrl = import.meta.env.VITE_API_URL;
const HEALTH_URL = envApiUrl
  ? `${envApiUrl.replace(/\/+$/, '').replace(/\/api$/, '')}/api/health`
  : '/api/health';
const SHOW_AFTER_MS = 2500;
const GIVE_UP_MS = 4 * 60 * 1000;

export default function ServerWakeBanner() {
  const [state, setState] = useState('checking'); // checking | waking | ready | failed
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let stopped = false;
    const started = Date.now();
    const showTimer = setTimeout(() => { if (!stopped) setState((s) => (s === 'checking' ? 'waking' : s)); }, SHOW_AFTER_MS);
    const tick = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);

    (async () => {
      while (!stopped && Date.now() - started < GIVE_UP_MS) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 30000);
          const res = await fetch(HEALTH_URL, { signal: ctrl.signal, cache: 'no-store' });
          clearTimeout(t);
          if (res.ok) {
            const body = await res.json().catch(() => ({}));
            if (String(body?.components?.mlService || '').startsWith('connected')) {
              if (!stopped) setState('ready');
              return;
            }
          }
        } catch { /* still starting */ }
        await new Promise((r) => setTimeout(r, 4000));
      }
      if (!stopped) setState('failed');
    })();

    return () => { stopped = true; clearTimeout(showTimer); clearInterval(tick); };
  }, []);

  if (state === 'checking' || state === 'ready') return null;
  return (
    <div role="status" aria-live="polite"
      className={`fixed top-0 inset-x-0 z-[60] px-4 py-2 text-center text-xs font-semibold shadow-sm ${
        state === 'failed' ? 'bg-rose-50 text-rose-800 border-b border-rose-200' : 'bg-amber-50 text-amber-900 border-b border-amber-200'}`}>
      {state === 'failed'
        ? 'The AgriVision servers did not respond. Please check your connection and reload the page.'
        : `Starting the AgriVision servers… (free cloud hosting sleeps when idle; this takes about a minute) ${seconds}s`}
    </div>
  );
}
