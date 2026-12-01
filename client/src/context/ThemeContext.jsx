import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export const AVAILABLE_THEMES = [
  { id: 'light', name: 'Light', description: 'Soft sky-blue atmosphere with dark matte hero', bg: '#f3f6fb', surface: '#ffffff', accent: '#1D72B8', badge: 'Primary' },
  { id: 'dark', name: 'Dark', description: 'Deep obsidian canvas with crisp light hero', bg: '#050912', surface: '#111b2e', accent: '#3B82F6', badge: 'Inverted' }
];

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('expense_tracker_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    if (saved && ['midnight', 'ocean', 'emerald', 'rose'].includes(saved)) return 'dark';
    return 'light';
  });

  useEffect(() => {
    localStorage.setItem('expense_tracker_theme', theme);
    const root = document.documentElement;

    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    root.setAttribute('data-theme', theme);
    root.classList.remove('theme-light', 'theme-dark', 'theme-midnight', 'theme-ocean', 'theme-emerald', 'theme-rose', 'theme-system');
    root.classList.add(`theme-${theme}`);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        isDark: theme === 'dark',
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
