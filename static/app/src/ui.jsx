import React, { useEffect, useId, useState } from 'react';
import { router } from '@forge/bridge';
import { call } from './state.js';
import { LEVEL_LABEL, dueText } from '../../../src/briefing.js';

export const fmtDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');

export const Level = ({ level }) => <span className={`level level-${level}`}>{LEVEL_LABEL[level]}</span>;

export const Due = ({ item }) => <span className={`due due-${item.state}`}>{dueText(item)}</span>;

export function Ticket({ item }) {
  if (!item || item.hidden) return <span className="restricted">Restricted ticket</span>;
  return <button type="button" className="link" onClick={() => router.open(`/browse/${item.key}`)}>{item.key}</button>;
}

/** A button that shows it is working and reports its own failure next to itself. */
export function Action({ run, children, kind = '', disabled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true); setError('');
    try { await run(); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <span className="action">
      <button type="button" className={`btn ${kind}`} disabled={busy || disabled} onClick={go}>{busy ? 'Working…' : children}</button>
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
}

export function Field({ label, hint, children }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {React.cloneElement(children, { id })}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function OwnerPicker({ id, value, onChange, issueId }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState([]);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    const t = setTimeout(() => call('users', { query, id: issueId }).then((p) => live && setPeople(p)).catch(() => live && setPeople([])), 200);
    return () => { live = false; clearTimeout(t); };
  }, [query, open, issueId]);
  return (
    <div className="picker">
      <input id={id} autoComplete="off" placeholder="Search people" value={open ? query : value?.displayName || ''}
        onFocus={() => { setQuery(''); setOpen(true); }} onChange={(e) => setQuery(e.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && (
        <ul className="options">
          {people.map((p) => <li key={p.accountId}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(p); setOpen(false); document.activeElement?.blur(); }}>{p.displayName}</button></li>)}
          {!people.length && <li className="hint">No one found</li>}
        </ul>
      )}
    </div>
  );
}
