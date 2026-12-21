import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Chrome offers "install" once, early, often before React has mounted: keep the
// event so the Install button can use it later.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__avInstallPrompt = e;
  window.dispatchEvent(new Event('av-install-ready'));
});
window.addEventListener('appinstalled', () => {
  window.__avInstallPrompt = null;
  window.dispatchEvent(new Event('av-install-ready'));
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Installable phone app. Only in the built site: in development the service
// worker would serve stale modules and break hot reload.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
