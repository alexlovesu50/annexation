import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './side.css';
import { loadLang, startTranslator } from './i18n';

// the dictionary first, so the first screen is already in the player's language; without it the game runs in English
void loadLang().catch(() => {}).then(() => {
  createRoot(document.getElementById('root')!).render(<App />);
  startTranslator();
});

// installable app: register the service worker in production builds only (dev uses Vite's live reload)
// a new version was put online while this page was open: the part asked for is gone, so load the page afresh (once)
window.addEventListener('vite:preloadError', (e) => {
  if (Date.now() - Number(sessionStorage.getItem('annex.fresh') ?? 0) < 30000) return;
  e.preventDefault(); sessionStorage.setItem('annex.fresh', String(Date.now())); location.reload();
});
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
