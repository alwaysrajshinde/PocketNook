/**
 * Home & Small Features Customization Service
 * Persists locally and syncs to the user's cloud account via api.updateSettings({ home_customization_json }).
 */

import * as api from './api';

const STORAGE_KEY = 'pn_home_customization_v1';
export const HOME_CUSTOMIZATION_EVENT = 'pn_home_customization_changed';

export const DEFAULT_QUICK_TOOLS_ORDER = ['checkin', 'calendar', 'goals', 'bills'];
export const DEFAULT_DATE_CYCLE_LANGUAGES = ['en', 'hi', 'mr', 'es'];

export const DEFAULT_HOME_CUSTOMIZATION = {
  showTodayWeekStrip: true,
  showSpeedChips: true,
  showTopCategories: true,
  multilingualDate: true,
  dateCycleLanguages: [...DEFAULT_DATE_CYCLE_LANGUAGES],
  dateFormat: 'DD/MM/YYYY',
  numberFormat: 'en-IN',
  quickTools: {
    checkin: true,
    calendar: true,
    goals: true,
    bills: true
  },
  quickToolsOrder: [...DEFAULT_QUICK_TOOLS_ORDER],
  updatedAt: null
};

function sanitizePrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const qtSrc = src.quickTools && typeof src.quickTools === 'object' ? src.quickTools : {};

  const validTools = new Set(DEFAULT_QUICK_TOOLS_ORDER);
  const rawOrder = Array.isArray(src.quickToolsOrder) ? src.quickToolsOrder : [];
  const filteredOrder = rawOrder.filter((id) => validTools.has(id));
  const missingTools = DEFAULT_QUICK_TOOLS_ORDER.filter((id) => !filteredOrder.includes(id));

  const validLangs = new Set(DEFAULT_DATE_CYCLE_LANGUAGES);
  const rawLangs = Array.isArray(src.dateCycleLanguages) ? src.dateCycleLanguages : [];
  const filteredLangs = rawLangs.filter((code) => validLangs.has(code));
  const dateCycleLanguages = filteredLangs.length > 0 ? filteredLangs : [...DEFAULT_DATE_CYCLE_LANGUAGES];

  const validDateFormats = new Set(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']);
  const dateFormat = validDateFormats.has(src.dateFormat) ? src.dateFormat : 'DD/MM/YYYY';
  const numberFormat = src.numberFormat === 'en-US' ? 'en-US' : 'en-IN';

  return {
    showTodayWeekStrip: src.showTodayWeekStrip !== false,
    showSpeedChips: src.showSpeedChips !== false,
    showTopCategories: src.showTopCategories !== false,
    multilingualDate: src.multilingualDate !== false,
    dateCycleLanguages,
    dateFormat,
    numberFormat,
    quickTools: {
      checkin: qtSrc.checkin !== false,
      calendar: qtSrc.calendar !== false,
      goals: qtSrc.goals !== false,
      bills: qtSrc.bills !== false
    },
    quickToolsOrder: [...filteredOrder, ...missingTools],
    updatedAt: src.updatedAt || null
  };
}

export function loadHomeCustomization() {
  if (typeof window === 'undefined') return { ...DEFAULT_HOME_CUSTOMIZATION };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HOME_CUSTOMIZATION };
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_HOME_CUSTOMIZATION };
  }
}

export function saveHomeCustomization(partialOrFull, { syncCloud = true } = {}) {
  const current = loadHomeCustomization();
  const merged = sanitizePrefs({
    ...current,
    ...partialOrFull,
    quickTools: {
      ...current.quickTools,
      ...(partialOrFull?.quickTools || {})
    },
    updatedAt: new Date().toISOString()
  });

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new Event(HOME_CUSTOMIZATION_EVENT));
    } catch {}
  }

  if (syncCloud) {
    api.updateSettings({ home_customization_json: JSON.stringify(merged) }).catch(() => {});
  }

  return merged;
}

export function resetHomeCustomization() {
  return saveHomeCustomization({
    ...DEFAULT_HOME_CUSTOMIZATION,
    dateCycleLanguages: [...DEFAULT_DATE_CYCLE_LANGUAGES],
    quickTools: { ...DEFAULT_HOME_CUSTOMIZATION.quickTools },
    quickToolsOrder: [...DEFAULT_QUICK_TOOLS_ORDER]
  });
}

export function hydrateHomeCustomizationFromSettings(settingsObj) {
  if (!settingsObj || !settingsObj.home_customization_json) return loadHomeCustomization();
  try {
    const remote = typeof settingsObj.home_customization_json === 'string'
      ? JSON.parse(settingsObj.home_customization_json)
      : settingsObj.home_customization_json;
    if (!remote || typeof remote !== 'object') return loadHomeCustomization();

    const local = loadHomeCustomization();
    const remoteTs = remote.updatedAt ? Date.parse(remote.updatedAt) : 0;
    const localTs = local.updatedAt ? Date.parse(local.updatedAt) : 0;

    if (!local.updatedAt || remoteTs >= localTs) {
      const sanitized = sanitizePrefs(remote);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
          window.dispatchEvent(new Event(HOME_CUSTOMIZATION_EVENT));
        } catch {}
      }
      return sanitized;
    }
    return local;
  } catch {
    return loadHomeCustomization();
  }
}
