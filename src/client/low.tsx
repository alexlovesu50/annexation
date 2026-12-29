// Phones have little height: there a part of a page is one line that says how things stand, and opens at a tap.
import { useEffect, useState, type ReactNode } from 'react';

export function useMedia(query: string) {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query), h = () => setOn(m.matches); h(); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, [query]);
  return on;
}
export const useLow = () => useMedia('(max-width: 600px), (max-height: 520px)');

const kept = new Map<string, boolean>();   // what was opened stays open when one comes back to the page
/** Open or closed, remembered by name. */
export function useKeptOpen(id: string, start = false): [boolean, () => void] {
  const [open, setOpen] = useState(kept.get(id) ?? start);
  return [open, () => { kept.set(id, !open); setOpen(!open); }];
}
export const Chevron = ({ open }: { open: boolean }) => <svg className={'chev' + (open ? ' up' : '')} viewBox="0 0 16 16" width="12" height="12" aria-hidden><path d="M4 6.2l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** On a phone: a line (`head`) that opens; elsewhere `wide` (if any) with everything under it, as ever. */
export function Drop({ id, head, wide, start, className = '', children }: { id: string; head: ReactNode; wide?: ReactNode; start?: boolean; className?: string; children: ReactNode }) {
  const low = useLow(), [open, flip] = useKeptOpen(id, start);
  if (!low) return <>{wide}{children}</>;
  return (
    <div className={'drop ' + className + (open ? ' open' : '')}>
      <button className="drophead" aria-expanded={open} onClick={flip}>{head}<Chevron open={open} /></button>
      {open && <div className="dropbody">{children}</div>}
    </div>);
}
