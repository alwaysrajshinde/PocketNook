export function isQaEnvironment() {
  if (import.meta.env?.VITE_IS_QA === 'true') return true;
  if (typeof window === 'undefined') return false;
  const path = (window.location?.pathname || '').toLowerCase();
  const host = (window.location?.hostname || '').toLowerCase();
  return path.includes('pocketnook-qa') || host.includes('-qa');
}

export const IS_QA = isQaEnvironment();
export const APP_DISPLAY_NAME = IS_QA ? 'PocketNook QA' : 'PocketNook';
export const CHAT_DISPLAY_NAME = IS_QA ? 'PocketNook Chat · QA' : 'PocketNook Chat';

/**
 * Official PocketNook two-tone wordmark color tokens.
 * - `darkSurface` (Navbar / Official dark landing page): Pocket (#FFFFFF) + Nook (#60A5FA)
 * - `lightSurface` (Light UI surfaces): Pocket (#0B1220) + Nook (#1D72B8)
 */
export const POCKETNOOK_WORDMARK_TOKENS = {
  darkSurface: {
    pocket: '#FFFFFF',
    nook: '#60A5FA',
    background: '#0B1220',
  },
  lightSurface: {
    pocket: '#0B1220',
    nook: '#1D72B8',
    background: '#F4F7FB',
  },
};

export function applyDocumentQaBranding() {
  if (!IS_QA || typeof document === 'undefined') return;
  document.title = 'PocketNook QA';
  const appNameMeta = document.querySelector('meta[name="application-name"]');
  if (appNameMeta) appNameMeta.setAttribute('content', 'PocketNook QA');
  const appleTitleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitleMeta) appleTitleMeta.setAttribute('content', 'PocketNook QA');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', '#D97706');
  const iconLink = document.querySelector('link[rel="icon"]');
  if (iconLink) iconLink.setAttribute('href', './icon-qa.svg?v=2515');
}
