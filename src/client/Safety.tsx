// Staying safe among strangers: report or block another person, and delete your own account.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState, Player } from '../shared/types';
import { deleteAccount, myWays, useAccount } from './account';
import { deleteWithGoogle } from './google';
import { useBack } from './back';
import { L, getLang } from './i18n';
import { pushToast } from './motion';
import { blockPerson, reportPerson } from './net';

export const isPerson = (p: Player | undefined, me: string) => !!p && p.id !== me && !p.isBot && !p.isIndependent;

const REASONS: [string, string, string][] = [
  ['abuse', 'Insults or harassment', '욕설·괴롭힘'], ['hate', 'Hate speech', '혐오 발언'], ['sexual', 'Sexual content', '성적인 내용'],
  ['spam', 'Spam or advertising', '도배·광고'], ['name', 'Offensive name', '부적절한 이름'], ['other', 'Something else', '기타'],
];

/** "⋯" beside another person's message or name: report them, block them, or both. */
export function PersonButton({ s, me, id, messageId, label }: { s: GameState; me: string; id: string; messageId?: number; label?: boolean }) {
  const [open, setOpen] = useState(false);
  const p = s.players.find((x) => x.id === id);
  if (!isPerson(p, me)) return null;
  return (
    <>
      <button className={label ? 'small' : 'msgmore'} data-notr aria-label={L(`Report or block ${p!.name}`, `${p!.name} 신고·차단`)} onClick={() => setOpen(true)}>{label ? L('Report · block', '신고·차단') : '⋯'}</button>
      {open && createPortal(<PersonModal s={s} p={p!} messageId={messageId} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function PersonModal({ s, p, messageId, onClose }: { s: GameState; p: Player; messageId?: number; onClose: () => void }) {
  const blocked = !!s.blocked?.includes(p.id);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [also, setAlso] = useState(!blocked);
  const [busy, setBusy] = useState(false);
  const message = s.chat.find((m) => m.id === messageId)?.text;
  useBack(true, onClose);
  const block = async (on: boolean) => {
    setBusy(true);
    if (await blockPerson(p.id, on)) { pushToast(on ? L('Blocked. You will no longer see their messages.', '차단했어요. 이제 이 사람의 메시지가 보이지 않아요.') : L('Unblocked.', '차단을 풀었어요.'), 'info', 3500); onClose(); }
    setBusy(false);
  };
  const report = async () => {
    setBusy(true);
    if (await reportPerson({ about: p.id, reason, note, messageId })) {
      if (also && !blocked) await blockPerson(p.id, true);
      pushToast(L('Report sent. Thank you.', '신고했어요. 알려 주셔서 고마워요.'), 'info', 3500);
      onClose();
    }
    setBusy(false);
  };
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal safety" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={L('Report or block', '신고·차단')} data-notr>
        <div className="row"><h3 className="grow"><span className="swatch" style={{ background: p.color }} /> {p.name}</h3><button className="small" onClick={onClose} aria-label={L('Close', '닫기')}>✕</button></div>
        {message && <blockquote>{message}</blockquote>}
        <div className="reasons" role="radiogroup" aria-label={L('Why?', '신고 이유')}>
          {REASONS.map(([k, en, ko]) => <button key={k} role="radio" aria-checked={reason === k} className={reason === k ? 'on' : ''} onClick={() => setReason(k)}>{L(en, ko)}</button>)}
        </div>
        <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('Anything to add? (optional)', '덧붙일 말 (선택)')} />
        {!blocked && <label className="setrow"><span className="grow">{L('Also block', '차단도 하기')}<small className="muted">{L('Hides their messages and speeches in this game.', '이 게임에서 이 사람의 메시지와 연설을 숨겨요.')}</small></span>
          <input type="checkbox" className="switch" checked={also} onChange={(e) => setAlso(e.target.checked)} /></label>}
        <small className="muted">{L('The report includes both names and their last few messages.', '신고에는 두 사람의 이름과 상대가 최근에 보낸 메시지 몇 개가 함께 들어가요.')}</small>
        <div className="row" style={{ gap: 8 }}>
          <button disabled={busy} onClick={() => block(!blocked)}>{blocked ? L('Unblock', '차단 풀기') : L('Only block', '차단만 하기')}</button>
          <span className="grow" />
          <button className="danger" disabled={busy || !reason} data-why={L('Choose a reason first', '이유를 먼저 골라 주세요')} onClick={report}>{L('Report', '신고하기')}</button>
        </div>
      </div>
    </div>
  );
}

/** Whom you have blocked in this game, with a way back. */
export function BlockedList({ s }: { s: GameState }) {
  if (!s.blocked?.length) return null;
  return <div className="blockedlist" data-notr>{s.blocked.map((id) => { const p = s.players.find((x) => x.id === id); return p && (
    <span key={id} className="muted">{L(`${p.name} is blocked`, `${p.name} 차단됨`)} <button className="small" onClick={() => blockPerson(id, false)}>{L('Unblock', '풀기')}</button></span>); })}</div>;
}

/** Deleting the account: says what goes, asks for the password, then it is gone. */
export function DeleteAccount({ onDone }: { onDone?: () => void }) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!account) return null;
  if (!open) return <button type="button" className="linkish" data-notr onClick={() => setOpen(true)}>{L('Delete account', '계정 삭제')}</button>;
  const google = myWays().nopw;   // no password to ask for: Google asks who is there
  const go = async () => {
    if (google) { setBusy(true); deleteWithGoogle(); return; }
    setBusy(true); setErr('');
    const r = await deleteAccount(pw);
    setBusy(false); setPw('');
    if (!r.ok) { setErr(r.error === 'Wrong password' ? L('Wrong password', '비밀번호가 맞지 않아요') : r.error?.startsWith('Too many') ? L('Too many tries. Wait 10 minutes.', '너무 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.') : L('Could not delete the account. Try again.', '계정을 삭제하지 못했어요. 다시 해 주세요.')); return; }
    pushToast(L('Your account has been deleted.', '계정을 삭제했어요.'), 'info', 4000);
    onDone?.();
  };
  return (
    <form className="delacct" data-notr onSubmit={(e) => { e.preventDefault(); if ((pw || google) && !busy) go(); }}>
      <b>{L(`Delete the account ${account.name}?`, `${account.name} 계정을 삭제할까요?`)}</b>
      <ul>
        <li>{L('Your ID, password and list of games are deleted at once and cannot be brought back.', 'ID, 비밀번호, 게임 목록이 바로 지워지고 되돌릴 수 없어요.')}</li>
        <li>{L('Games you play only against the AI are deleted.', 'AI하고만 하던 게임은 삭제돼요.')}</li>
        <li>{L('In games with other people your name and messages are removed, and an AI plays on for you.', '다른 사람과 하던 게임에서는 내 이름과 메시지가 지워지고, AI가 대신 이어서 해요.')}</li>
      </ul>
      <input type="text" autoComplete="username" value={account.name} readOnly hidden />
      {google ? <p className="muted">{L('Google asks who you are, then the account is deleted.', 'Google에서 본인 확인을 하면 바로 삭제돼요.')}</p> : <input type="password" autoComplete="current-password" placeholder={L('Password', '비밀번호')} value={pw} onChange={(e) => setPw(e.target.value)} maxLength={200} autoFocus />}
      {err && <div className="warnv" style={{ fontSize: 13 }}>{err}</div>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" onClick={() => { setOpen(false); setPw(''); setErr(''); }}>{L('Keep it', '그만두기')}</button>
        <span className="grow" />
        <button type="submit" className="danger" disabled={busy || (!pw && !google)} data-why={L('Enter your password', '비밀번호를 입력해 주세요')}>{L('Delete for good', '영구 삭제')}</button>
      </div>
    </form>
  );
}

export const PrivacyLink = () => <><a className="linkish" href={`/terms.html?lang=${getLang()}`} target="_blank" rel="noopener" data-notr>{L('Terms of service', '서비스 약관')}</a><a className="linkish" href={`/privacy.html?lang=${getLang()}`} target="_blank" rel="noopener" data-notr>{L('Privacy policy', '개인정보처리방침')}</a></>;
