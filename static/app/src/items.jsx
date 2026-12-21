import React, { useState } from 'react';
import { Action, Due, Field, Level, OwnerPicker, Ticket, fmtDate } from './ui.jsx';
import { addDays } from '../../../src/engine/risk.js';

const CONFIDENCE = { high: 'Strong match', medium: 'Possible match', low: 'Weak match' };

function Evidence({ evidence }) {
  if (!evidence) return null;
  return <blockquote>{evidence.before}<mark>{evidence.match}</mark>{evidence.after}<cite>{evidence.source}</cite></blockquote>;
}

export function ReviewCard({ item, state, act, compact }) {
  const [open, setOpen] = useState(Boolean(compact));
  const [type, setType] = useState(item.type);
  const [equipment, setEquipment] = useState(item.equipment || '');
  const [owner, setOwner] = useState(item.owner);
  const [expiresAt, setExpiresAt] = useState(addDays(state.today, 14));
  const other = (c) => state.items.find((i) => i.id === c.itemIds.find((id) => id !== item.id));
  const { id, rev } = item;

  return (
    <article className="card review-card">
      {!compact && (
        <div className="card-head">
          <div><h2>{item.summary}</h2><p className="muted"><Ticket item={item} /> {item.done ? 'Closed ticket' : 'Open ticket'}. In place since {fmtDate(item.installedAt)}{item.installedFrom === 'created' ? ' (ticket date)' : ''}.</p></div>
          <span className={`confidence ${item.confidence}`}>{CONFIDENCE[item.confidence]}</span>
        </div>
      )}
      <Evidence evidence={item.evidence} />
      <p className="muted">{item.reasons.join('. ')}.</p>
      {item.preview.map((c) => (
        <p key={c.id} className={`preview ${c.level}`}><Level level={c.level} /> <span>If confirmed: <strong>{c.title.toLowerCase()}</strong> on {c.where.join(' and ')}, together with <Ticket item={other(c)} />. {c.why}</span></p>
      ))}
      {open && (
        <div className="form">
          <Field label="Equipment"><input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="V-101" /></Field>
          <Field label="Type of change"><select value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(state.types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Owner"><OwnerPicker value={owner} onChange={setOwner} issueId={id} /></Field>
          <Field label="End date"><input type="date" value={expiresAt} min={state.today} onChange={(e) => setExpiresAt(e.target.value)} /></Field>
        </div>
      )}
      <div className="row">
        {open
          ? <Action kind="primary" run={() => act('confirm', { id, rev, type, equipment, owner, expiresAt }, `Confirmed on ${equipment.toUpperCase()}.`)}>Confirm it is in place</Action>
          : <button type="button" className="btn primary" onClick={() => setOpen(true)}>Still in place</button>}
        <Action run={() => act('dismiss', { id, rev }, 'Moved to "Not temporary" in the register.')}>Not temporary</Action>
      </div>
    </article>
  );
}

export function ItemCard({ item, state, act, history }) {
  const [mode, setMode] = useState(null);
  const [text, setText] = useState('');
  const [date, setDate] = useState(addDays(item.expiresAt > state.today ? item.expiresAt : state.today, 14));
  const { id, rev } = item;
  if (item.hidden) return <article className="card"><p><strong>{state.types[item.type]}</strong> <Due item={item} /></p><p className="restricted">Restricted ticket. Ask the responsible engineer for details.</p></article>;

  const start = (m) => { setMode(m); setText(''); };
  const send = (name, payload, done) => async () => { await act(name, { id, rev, ...payload }, done); setMode(null); };
  const FORMS = {
    remove: ['How was the removal checked?', 'Mark as removed', send('remove', { note: text }, 'Marked as removed.')],
    extend: ['Why is more time needed?', 'Ask for extension', send('request', { kind: 'extend', expiresAt: date, reason: text }, 'Extension requested.')],
    permanent: ['Why should this stay, and what review covers it?', 'Ask to make permanent', send('request', { kind: 'permanent', reason: text }, 'Request sent.')],
  };
  const form = FORMS[mode];

  return (
    <article className="card">
      <p><strong>{state.types[item.type]}</strong> <Due item={item} /></p>
      <p><Ticket item={item} /> {item.summary}</p>
      <Evidence evidence={item.evidence} />
      <p className="muted">Owner: {item.owner?.displayName || 'None'}. {item.expiresAt && `End date: ${fmtDate(item.expiresAt)}. `}{item.extensions ? `Extended ${item.extensions === 1 ? 'once' : `${item.extensions} times`}.` : ''}</p>

      {item.pending && (
        <div className="callout">
          <p><strong>{item.pending.by.displayName}</strong> asked to {item.pending.kind === 'extend' ? `extend this to ${fmtDate(item.pending.expiresAt)}` : 'make this permanent'}: {item.pending.reason}</p>
          {item.canDecide
            ? <div className="row"><Action kind="primary" run={send('decide', { approve: true }, 'Approved.')}>Approve</Action><Action run={send('decide', { approve: false }, 'Declined.')}>Decline</Action></div>
            : <p className="muted">A different person must approve this.</p>}
        </div>
      )}

      {item.status === 'active' && !form && (
        <div className="row">
          <button type="button" className="btn small" onClick={() => start('remove')}>Mark removed</button>
          {!item.pending && <><button type="button" className="btn small" onClick={() => start('extend')}>Extend</button><button type="button" className="btn small" onClick={() => start('permanent')}>Make permanent</button></>}
        </div>
      )}
      {item.status === 'dismissed' && <Action kind="small" run={send('restore', {}, 'Moved back to review.')}>Move back to review</Action>}
      {form && (
        <div className="stack">
          {mode === 'extend' && <Field label="New end date"><input type="date" value={date} min={state.today} onChange={(e) => setDate(e.target.value)} /></Field>}
          <Field label={form[0]}><textarea rows="2" value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <div className="row"><Action kind="primary small" disabled={!text.trim()} run={form[2]}>{form[1]}</Action><button type="button" className="btn small" onClick={() => setMode(null)}>Cancel</button></div>
        </div>
      )}
      {history && item.history?.length > 0 && (
        <ol className="history">{item.history.map((h, n) => <li key={n}><time>{fmtDate(h.at.slice(0, 10))}</time> {h.action} by {h.by}{h.note && `: ${h.note}`}</li>)}</ol>
      )}
    </article>
  );
}
