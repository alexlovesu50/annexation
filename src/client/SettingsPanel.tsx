// Game settings (⚙ in the top bar): music, look, language, help and the rejoin link. Saved on this device.
import { Glide } from './motion';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { musicPrefs, onMusic, setMusic } from './music';
import { getLang, setLang } from './i18n';
import { setTheme, useTheme } from './theme';

type Extra = { onHelp?: () => void; link?: string };

export function SettingsButton(x: Extra) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="small iconbtn" data-tip="Game settings" aria-label="Settings" onClick={() => setOpen(true)}>⚙</button>
      {open && createPortal(<SettingsModal {...x} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function SettingsModal({ onClose, onHelp, link }: Extra & { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [p, setP] = useState(musicPrefs());
  useEffect(() => onMusic(() => setP(musicPrefs())), []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const lang = getLang();
  const theme = useTheme();
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal settings" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Game settings">
        <div className="row"><h3 className="grow">⚙ {'Game settings'}</h3><button className="small" onClick={onClose} aria-label="Close">✕</button></div>

        <section>
          <h4>🎵 {'Music'}</h4>
          <label className="setrow">
            <span className="grow">{'Background music'}<small className="muted">{'Changes with the scene: running the nation, battle, diplomacy, the end of the game.'}</small></span>
            <input type="checkbox" className="switch" checked={p.on} onChange={(e) => setMusic({ on: e.target.checked })} />
          </label>
          <label className={'setrow' + (p.on ? '' : ' off')}>
            <span className="grow">{'Volume'}</span>
            <input type="range" min={0} max={1} step={0.05} value={p.vol} disabled={!p.on} onChange={(e) => setMusic({ vol: +e.target.value })} />
            <b className="vol">{Math.round(p.vol * 100)}%</b>
          </label>
        </section>

        <section>
          <h4>🎨 {'Look'}</h4>
          <Glide className="seg">
            <button className={theme === 'calm' ? 'on' : ''} onClick={() => setTheme('calm')}>{'Calm'}</button>
            <button className={theme === 'neon' ? 'on' : ''} onClick={() => setTheme('neon')}>{'Neon'}</button>
          </Glide>
          <small className="muted">{'Calm: muted colours without glow, easier on the eyes. Neon: bright gradients and glow.'}</small>
        </section>

        <section>
          <h4>🌐 {'Language'}</h4>
          <Glide className="seg">
            <button className={lang === 'ko' ? 'on' : ''} onClick={() => lang !== 'ko' && setLang('ko')} data-notr>한국어</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => lang !== 'en' && setLang('en')} data-notr>English</button>
          </Glide>
        </section>

        {onHelp && (
          <section>
            <h4>❓ {'Help'}</h4>
            <button onClick={() => { onClose(); onHelp(); }}>{'Explain this screen again'}</button>
          </section>
        )}

        {link && (
          <section>
            <h4>🔗 {'Play on another device'}</h4>
            <small className="muted">{'This device rejoins by itself. To continue on another phone or computer, open this link there.'}</small>
            <small className="warnnote">{'Keep this link to yourself: whoever opens it plays as you.'}</small>
            <div className="row" style={{ gap: 6 }}>
              <input readOnly value={link} className="mono grow" style={{ fontSize: 12 }} onFocus={(e) => e.target.select()} data-notr />
              <button className="small" onClick={() => { navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {}); }}>{copied ? 'Copied ✓' : 'Copy'}</button>
            </div>
          </section>
        )}

        <small className="muted setversions"><span>{'Game version'}</span> <span data-notr>{__APP_VERSION__}</span> · <span>{'Security update'}</span> <span data-notr>{__SECURITY_PATCH__}</span></small>
      </div>
    </div>
  );
}
