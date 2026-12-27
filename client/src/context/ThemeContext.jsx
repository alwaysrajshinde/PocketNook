import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export const AVAILABLE_THEMES = [
  { id: 'light', name: 'Light', description: 'Soft sky-blue atmosphere with dark hero', bg: '#f3f6fb', surface: '#ffffff', accent: '#1D72B8', badge: 'Primary' },
  { id: 'dark', name: 'Dark', description: 'Midnight sapphire wash with glass hero', bg: '#050912', surface: '#111b2e', accent: '#3B82F6', badge: 'Hero Dark' },
  { id: 'amoled', name: 'AMOLED Black', description: 'Pure #000000 OLED canvas for battery', bg: '#000000', surface: '#0A0E17', accent: '#38BDF8', badge: 'OLED' }
];

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('expense_tracker_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'amoled') return saved;
    if (saved && ['midnight', 'ocean', 'emerald', 'rose'].includes(saved)) return 'dark';
    return 'light';
  });

  useEffect(() => {
    localStorage.setItem('expense_tracker_theme', theme);
    if (theme === 'dark' || theme === 'amoled') {
      localStorage.setItem('expense_tracker_last_dark', theme);
    }
    const root = document.documentElement;
    const isDarkTheme = theme === 'dark' || theme === 'amoled';

    if (isDarkTheme) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    root.setAttribute('data-theme', theme);
    root.classList.remove('theme-light', 'theme-dark', 'theme-amoled', 'theme-midnight', 'theme-ocean', 'theme-emerald', 'theme-rose', 'theme-system');
    root.classList.add(`theme-${theme}`);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => {
      if (prev === 'light') {
        const lastDark = localStorage.getItem('expense_tracker_last_dark');
        return lastDark === 'amoled' ? 'amoled' : 'dark';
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
        isDark: theme === 'dark' || theme === 'amoled',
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
