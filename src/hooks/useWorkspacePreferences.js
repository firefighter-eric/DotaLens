import { useEffect, useState } from 'react';
import { TAB_IDS } from '../config/workspace.js';

const readTab = () => {
  const value = window.location.hash.slice(1);
  return Object.values(TAB_IDS).includes(value) ? value : TAB_IDS.overview;
};

export function useWorkspacePreferences() {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('dotalens.language') === 'en' ? 'en' : 'zh'; }
    catch { return 'zh'; }
  });
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('dotalens.theme') === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  });
  const [activeTab, updateTab] = useState(readTab);
  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    try { localStorage.setItem('dotalens.language', lang); } catch { /* Storage may be unavailable. */ }
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#0d1117' : '#ffffff');
    }
    try { localStorage.setItem('dotalens.theme', theme); } catch { /* Storage may be unavailable. */ }
  }, [theme]);
  useEffect(() => {
    const readLocation = () => updateTab(readTab());
    window.addEventListener('hashchange', readLocation);
    window.addEventListener('popstate', readLocation);
    return () => {
      window.removeEventListener('hashchange', readLocation);
      window.removeEventListener('popstate', readLocation);
    };
  }, []);
  const setActiveTab = (tab) => {
    if (!Object.values(TAB_IDS).includes(tab)) return;
    if (window.location.hash !== `#${tab}`) window.history.pushState(null, '', `#${tab}`);
    updateTab(tab);
  };
  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  return { lang, setLang, theme, setTheme, toggleTheme, activeTab, setActiveTab };
}
