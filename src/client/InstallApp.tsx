// "Install app" on the home screen. Android / desktop Chrome: the browser's own install prompt.
// iPhone / iPad Safari has no prompt, so it shows the two taps: Share, then Add to Home Screen.
import { useEffect, useState } from 'react';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()); });
}

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function InstallApp() {
  const [, bump] = useState(0);
  const [howto, setHowto] = useState(false);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  if (standalone()) return null;
  if (deferred) {
    return (
      <button className="install" onClick={async () => { const d = deferred!; await d.prompt(); await d.userChoice; deferred = null; bump((n) => n + 1); }}>
        <img src="/icons/icon-192.png" alt="" width={22} height={22} /> <span>Install app</span>
      </button>
    );
  }
  if (!isIOS()) return null;
  return (
    <div className="col" style={{ gap: 6 }}>
      <button className="install" onClick={() => setHowto(!howto)}><img src="/icons/icon-192.png" alt="" width={22} height={22} /> <span>Install on iPhone</span></button>
      {howto && (
        <ol className="installsteps">
          <li>Tap the <b>Share</b> button <span aria-hidden>(square with an arrow ↑)</span> at the bottom of Safari.</li>
          <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          <li>Open Annexation from its icon — it runs full-screen like an app.</li>
        </ol>
      )}
    </div>
  );
}
