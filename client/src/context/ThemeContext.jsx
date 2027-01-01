import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

const DARK_THEME_IDS = ['obsidian', 'sapphire', 'oled'];

export const AVAILABLE_THEMES = [
  { id: 'light', name: 'Light', description: 'Soft sky-blue atmosphere with crisp ink', bg: '#f3f6fb', surface: '#ffffff', accent: '#1D72B8', badge: 'Primary' },
  { id: 'obsidian', name: 'Obsidian Graphite', description: 'Neutral #09090B slate with electric sky accent', bg: '#09090b', surface: '#141418', accent: '#38BDF8', badge: 'Default Dark' },
  { id: 'sapphire', name: 'Midnight Sapphire', description: 'Atmospheric blue-wash dark twin of Light Mode', bg: '#071324', surface: '#0f1d34', accent: '#56B4FF', badge: 'Sapphire' },
  { id: 'oled', name: 'Pure OLED Carbon', description: 'Pitch-black #000000 canvas with carbon cards', bg: '#000000', surface: '#12141a', accent: '#2596FF', badge: 'OLED' }
];

function normalizeThemeId(raw) {
  if (raw === 'light') return 'light';
  if (DARK_THEME_IDS.includes(raw)) return raw;
  if (raw === 'amoled') return 'oled';
  if (raw && ['dark', 'midnight', 'ocean', 'emerald', 'rose'].includes(raw)) return 'obsidian';
  return 'light';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem('expense_tracker_theme');
    return normalizeThemeId(saved);
  });

  const setTheme = (next) => {
    setThemeState(normalizeThemeId(next));
  };

  useEffect(() => {
    localStorage.setItem('expense_tracker_theme', theme);
    if (DARK_THEME_IDS.includes(theme)) {
      localStorage.setItem('expense_tracker_last_dark', theme);
    }
    const root = document.documentElement;
    const isDarkTheme = DARK_THEME_IDS.includes(theme);

    if (isDarkTheme) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    root.setAttribute('data-theme', theme);
    root.classList.remove(
      'theme-light', 'theme-dark', 'theme-amoled',
      'theme-obsidian', 'theme-sapphire', 'theme-oled',
      'theme-midnight', 'theme-ocean', 'theme-emerald', 'theme-rose', 'theme-system'
    );
    root.classList.add(`theme-${theme}`);
  }, [theme]);

  const toggleTheme = () => {
    setThemeState((prev) => {
      if (prev === 'light') {
        const lastDark = localStorage.getItem('expense_tracker_last_dark');
        return DARK_THEME_IDS.includes(lastDark) ? lastDark : 'obsidian';
      }
      return 'light';
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        isDark: DARK_THEME_IDS.includes(theme),
        availableThemes: AVAILABLE_THEMES
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
