import React from 'react';
import { useStopgap } from './state.js';
import { ItemCard, ReviewCard } from './items.jsx';
import { Action, Level } from './ui.jsx';

export default function IssuePanel({ issueId }) {
  const { state, error, notice, act } = useStopgap();
  if (error) return <p className="error panel">{error}</p>;
  if (!state) return <p className="muted panel" role="status">Loading…</p>;
  const item = state.items.find((i) => i.id === issueId);
  const combos = state.combos.filter((c) => c.itemIds.includes(issueId));
  return (
    <div className="panel">
      {notice && <p className="notice" role="status">{notice}</p>}
      {!item && (
        <>
          <p>No temporary change is recorded for this ticket.</p>
          <Action run={() => act('addIssue', { id: issueId }, '')}>Add it to Stopgap</Action>
        </>
      )}
      {combos.map((c) => (
        <div key={c.id} className={`preview ${c.level}`}><Level level={c.level} /> <span><strong>{c.title}</strong> on {c.where.join(' and ')}. {c.why}</span></div>
      ))}
      {item?.status === 'candidate' && <ReviewCard item={item} state={state} act={act} compact />}
      {item && item.status !== 'candidate' && <ItemCard item={item} state={state} act={act} />}
    </div>
  );
}
