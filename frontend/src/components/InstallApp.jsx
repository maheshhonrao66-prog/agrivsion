import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, X, Share, PlusSquare, CheckCircle2, Loader2 } from 'lucide-react';

export const APK_URL = '/downloads/agrivision.apk';

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
const isAndroid = /Android/i.test(ua);
/** True inside the AgriVision Android app (its WebView adds this to the user agent). */
export const inNativeApp = /AgriVisionApp/.test(ua);

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function useInstallPrompt() {
  const [prompt, setPrompt] = useState(() => window.__avInstallPrompt || null);
  const [installed, setInstalled] = useState(isStandalone);
  useEffect(() => {
    const sync = () => { setPrompt(window.__avInstallPrompt || null); setInstalled(isStandalone()); };
    window.addEventListener('av-install-ready', sync);
    return () => window.removeEventListener('av-install-ready', sync);
  }, []);
  return { prompt, installed };
}

/** Is the APK on this server? (The SPA fallback answers missing files with index.html.) */
function useApkAvailable(open) {
  const [state, setState] = useState('unknown');
  useEffect(() => {
    if (!open || state !== 'unknown') return;
    fetch(APK_URL, { method: 'HEAD', cache: 'no-store' })
      .then((r) => setState(r.ok && !(r.headers.get('content-type') || '').includes('text/html') ? 'yes' : 'no'))
      .catch(() => setState('no'));
  }, [open, state]);
  return state;
}

function InstallSheet({ onClose, prompt }) {
  const apk = useApkAvailable(true);
  const [busy, setBusy] = useState(false);

  const installNow = async () => {
    if (!prompt) return;
    setBusy(true);
    try {
      prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') onClose();
    } finally {
      window.__avInstallPrompt = null;
      window.dispatchEvent(new Event('av-install-ready'));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 pb-8 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <img src="/icons/icon-192.png" alt="" className="w-12 h-12 rounded-2xl shrink-0" />
          <div className="flex-1 min-w-0">
            <h2 id="install-title" className="font-display text-lg font-extrabold text-slate-900 dark:text-white">Install AgriVision</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Opens full screen from your home screen, like any other app.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 space-y-3">
          {prompt && (
            <button type="button" onClick={installNow} disabled={busy} className="btn-primary w-full !py-3">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
              <span>Install app now</span>
            </button>
          )}

          {!isIOS && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-forest-600" /> Android app (APK)
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                A real Android app with camera, microphone and location access. After downloading, open the file and allow
                {' '}<em>Install unknown apps</em> for your browser when Android asks.
              </p>
              {apk === 'yes' ? (
                <a href={APK_URL} download="AgriVision.apk" className={`${prompt ? 'btn-secondary' : 'btn-primary'} w-full !py-3 mt-3`}>
                  <Download className="w-4 h-4" /> <span>Download APK</span>
                </a>
              ) : (
                <p className="mt-3 text-sm italic text-slate-400">
                  {apk === 'unknown' ? 'Checking…' : 'The APK has not been published on this server yet.'}
                </p>
              )}
            </div>
          )}

          {isIOS && (
            <ol className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-center gap-2"><Share className="w-4 h-4 text-forest-600 shrink-0" /> Tap <strong>Share</strong> in Safari's toolbar.</li>
              <li className="flex items-center gap-2"><PlusSquare className="w-4 h-4 text-forest-600 shrink-0" /> Choose <strong>Add to Home Screen</strong>.</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-forest-600 shrink-0" /> Tap <strong>Add</strong>.</li>
            </ol>
          )}

          {!prompt && !isIOS && (
            <p className="text-xs text-slate-400">
              {isAndroid
                ? 'Or in Chrome: tap ⋮ then "Install app" / "Add to Home screen".'
                : 'On a computer: use the install icon at the right of the address bar.'}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Install button. variant "icon" for the top bar, "full" for the sign-in pages.
 * Hidden when already running as an installed app.
 */
export default function InstallAppButton({ variant = 'icon', className = '' }) {
  const { prompt, installed } = useInstallPrompt();
  const [open, setOpen] = useState(false);
  if (installed || inNativeApp) return null;

  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={className}
          title="Install the app"
          aria-label="Install the app"
        >
          <Download className="w-[18px] h-[18px]" />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={`btn-secondary w-full !py-3 ${className}`}>
          <Smartphone className="w-4 h-4" />
          <span>Install the app on your phone</span>
        </button>
      )}
      {open && <InstallSheet prompt={prompt} onClose={() => setOpen(false)} />}
    </>
  );
}
