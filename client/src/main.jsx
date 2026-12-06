import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import './index.css'
import App from './App.jsx'
import { applyDocumentQaBranding } from './utils/appBrand'
import { activatePendingUpdateOnColdLaunch, markAppBundleReady } from './services/appUpdateService'

applyDocumentQaBranding();

const isNativeCapacitor = Boolean(
  typeof window !== 'undefined' &&
  window.Capacitor?.isNativePlatform &&
  window.Capacitor.isNativePlatform()
);

// On Capacitor Android/iOS, assets are bundled locally on disk; a Service Worker causes stale-chunk errors on APK upgrades.
if ('serviceWorker' in navigator) {
  if (isNativeCapacitor) {
    window.addEventListener('load', async () => {
      try {
        const hadController = Boolean(navigator.serviceWorker.controller);
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if (hadController && !sessionStorage.getItem('pn_sw_purged')) {
          sessionStorage.setItem('pn_sw_purged', '1');
          window.location.reload();
        }
      } catch (err) {
        console.log('[Capacitor] Service Worker cleanup skipped:', err);
      }
    });
  } else if (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .then((reg) => {
          console.log('[PWA] Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.log('[PWA] Service Worker registration failed:', err);
        });
    });
  }
}

function renderPocketNookApp() {
  if (Capacitor.isNativePlatform()) {
    markAppBundleReady().catch(() => {});
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

if (Capacitor.isNativePlatform()) {
  activatePendingUpdateOnColdLaunch()
    .catch(() => {})
    .finally(() => {
      renderPocketNookApp();
    });
} else {
  renderPocketNookApp();
}
