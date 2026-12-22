import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { loadLang, startTranslator } from './i18n';

// the dictionary first, so the first screen is already in the player's language; without it the game runs in English
void loadLang().catch(() => {}).then(() => {
  createRoot(document.getElementById('root')!).render(<App />);
  startTranslator();
});

// installable app: register the service worker in production builds only (dev uses Vite's live reload)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
