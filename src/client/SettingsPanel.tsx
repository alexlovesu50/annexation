// Game settings (⚙ in the top bar): music, look, language, help and the rejoin link. Saved on this device.
import { Slab } from './stone/Stone';
import { Glide } from './motion';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { musicPrefs, onMusic, setMusic } from './music';
import { LANGS, getLang, setLang } from './i18n';
import { setGlass, setTheme, useGlass, useTheme } from './theme';
import { RejoinLink } from './RejoinLink';
import { myFounder, myHonor, useAccount } from './account';
import { GameColor } from './home/ColorPicker';
import { OwnBadges } from './end/badges';
import { DeleteAccount, PrivacyLink } from './Safety';
import { Aides } from './guide/Inauguration';
import { O } from './guide/office';
import { HOWTO, SETTING, SETTING_LAND, SETTING_LAND_TEXT, SETTING_TEXT, SETTING_TOUCH, SETTING_TOUCH_NONE, SETTING_TOUCH_TEXT, say } from './guide/say';
import { keep, useKept } from './guide/state';
import { canFeel, setHaptics, useHaptics } from './haptic';

type Extra = { onHelp?: () => void; link?: string };

export function SettingsButton(x: Extra & { stone?: boolean }) {
  const [open, setOpen] = useState(false), B = (x.stone ? Slab : 'button') as 'button';
  return (
    <>
      <B className="small iconbtn" aria-label="Settings" onClick={() => setOpen(true)} {...{ [x.stone ? 'icon' : 'children']: <svg className="ico" viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" aria-hidden>
          <circle cx="8" cy="8" r="3.7" strokeWidth={2.4} />
          <path strokeWidth={2.6} d="M8 .9v2.6M8 12.5v2.6M.9 8h2.6M12.5 8h2.6M2.98 2.98l1.84 1.84M11.18 11.18l1.84 1.84M2.98 13.02l1.84-1.84M11.18 4.82l1.84-1.84" />
        </svg> }} />
      {open && createPortal(<SettingsModal {...x} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function SettingsModal({ onClose, onHelp, link }: Extra & { onClose: () => void }) {
  const [p, setP] = useState(musicPrefs());
  useEffect(() => onMusic(() => setP(musicPrefs())), []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const lang = getLang();
  const theme = useTheme(), glass = useGlass(), touch = useHaptics();
  const account = useAccount();
  const reports = useKept().brief !== false;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal settings" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Game settings">
        <div className="row"><h3 className="grow">⚙ {'Game settings'}</h3><button className="small" onClick={onClose} aria-label="Close">✕</button></div>

        <section>
          <h4><i>🎵</i>{'Music'}</h4>
          <label className="setrow">
            <span className="grow">{'Background music'}</span>
            <input type="checkbox" className="switch" checked={p.on} onChange={(e) => setMusic({ on: e.target.checked })} />
          </label>
          <label className="setrow" data-notr>
            <span className="grow">{say(SETTING_LAND)}<small className="muted">{say(SETTING_LAND_TEXT)}</small></span>
            <input type="checkbox" className="switch" checked={p.land ?? p.on} onChange={(e) => setMusic({ land: e.target.checked })} />
          </label>
          <label className={'setrow' + (p.on || p.land ? '' : ' off')}>
            <span className="grow">{'Volume'}</span>
            <input type="range" min={0} max={1} step={0.05} value={p.vol} disabled={!p.on && !p.land} onChange={(e) => setMusic({ vol: +e.target.value })} />
            <b className="vol">{Math.round(p.vol * 100)}%</b>
          </label>
        </section>

        <section data-notr>
          <h4><i>📳</i>{say(SETTING_TOUCH)}</h4>
          <label className={'setrow' + (canFeel() ? '' : ' off')} aria-label={say(SETTING_TOUCH)}>
            <span className="grow"><small className="muted">{say(canFeel() ? SETTING_TOUCH_TEXT : SETTING_TOUCH_NONE)}</small></span>
            <input type="checkbox" className="switch" checked={touch && canFeel()} disabled={!canFeel()} onChange={(e) => setHaptics(e.target.checked)} />
          </label>
        </section>

        <section>
          <h4><i>🎨</i>{'Look'}</h4>
          <GameColor />
          <Glide className="seg">
            <button className={theme === 'calm' ? 'on' : ''} onClick={() => setTheme('calm')}>{'Calm'}</button>
            <button className={theme === 'neon' ? 'on' : ''} onClick={() => setTheme('neon')}>{'Neon'}</button>
          </Glide>
          <small className="muted">{'Calm: muted colours without glow, easier on the eyes. Neon: bright gradients and glow.'}</small>
          <label className="setrow">
            <span className="grow">{'See-through panels'}<small className="muted">{'Panels of satin glass: the map glows softly through them. Off: solid panels, easier to read.'}</small></span>
            <input type="checkbox" className="switch" checked={glass} onChange={(e) => setGlass(e.target.checked)} />
          </label>
        </section>

        <section>
          <h4><i>🌐</i>{'Language'}</h4>
          <Glide className="seg langs">
            {LANGS.map(([l, name]) => <button key={l} lang={l} className={lang === l ? 'on' : ''} onClick={() => lang !== l && setLang(l)} data-notr>{name}</button>)}
          </Glide>
        </section>

        {onHelp && (
          <section>
            <h4><i>❓</i>{'Help'}</h4>
            <div className="setaide" data-notr><span>{say(O.who)}</span><Aides /></div>
            <label className="setrow" data-notr>
              <span className="grow">{say(SETTING)}<small className="muted">{say(SETTING_TEXT)}</small></span>
              <input type="checkbox" className="switch" checked={reports} onChange={(e) => keep({ brief: e.target.checked })} />
            </label>
            <button data-notr onClick={() => { onClose(); window.dispatchEvent(new Event('annex:handbook')); }}>📖 {say(HOWTO)}</button>
            <button onClick={() => { onClose(); onHelp(); }}>{'Explain this screen again'}</button>
          </section>
        )}

        {link && (
          <section>
            <h4><i>🔗</i>{'Play on another device'}</h4>
            <RejoinLink link={link} />
          </section>
        )}

        {account && (
          <section>
            <h4><i>👤</i>{'Account'} · <span data-notr>{account.name}</span></h4>
            <OwnBadges p={{ founder: myFounder(), honor: myHonor() }} />
            <DeleteAccount onDone={() => { location.href = location.pathname; }} />
          </section>
        )}

        <PrivacyLink />
        <small className="muted setversions"><span>{'Game version'}</span> <span data-notr>{__APP_VERSION__}</span> · <span>{'Security update'}</span> <span data-notr>{__SECURITY_PATCH__}</span></small>
      </div>
    </div>
  );
}
