// The link that continues this seat on another phone or computer.
import { useState } from 'react';

export function RejoinLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <small className="muted">{'This device rejoins by itself. To continue on another phone or computer, open this link there.'}</small>
      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <input readOnly value={link} className="mono grow" aria-label="Rejoin link" style={{ fontSize: 12, minWidth: 0 }} onFocus={(e) => e.target.select()} data-notr />
        <button className="small" onClick={() => { navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {}); }}>{copied ? 'Copied ✓' : 'Copy'}</button>
      </div>
      <small className="warnnote">{'Keep this link to yourself: whoever opens it plays as you.'}</small>
    </>
  );
}
