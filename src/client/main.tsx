import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { startTranslator } from './i18n';

createRoot(document.getElementById('root')!).render(<App />);
startTranslator();

// installable app: register the service worker in production builds only (dev uses Vite's live reload)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
