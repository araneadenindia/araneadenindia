import { useEffect, useState } from 'react';

export type ConnectTheme = 'dark' | 'light';

const STORAGE_KEY = 'ad_connect_theme';

export function getInitialConnectTheme(): ConnectTheme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return 'dark';
}

export function applyConnectTheme(theme: ConnectTheme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {}
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-ad-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#080808' : '#F7F5F3');
  }
}

export function useConnectTheme(): [ConnectTheme, () => void] {
  const [theme, setTheme] = useState<ConnectTheme>(() => getInitialConnectTheme());

  useEffect(() => {
    applyConnectTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggle = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  return [theme, toggle];
}
