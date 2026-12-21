import React, { useMemo, useState } from 'react';
import { router } from '@forge/bridge';
import { call, useStopgap } from './state.js';
import PlantMap from './PlantMap.jsx';
import { ItemCard, ReviewCard } from './items.jsx';
import Setup, { LoadSample } from './Setup.jsx';
import { Action, Due, Level, Ticket, fmtDate } from './ui.jsx';
import { briefingData, briefingLead, count, DISCLAIMER } from '../../../src/briefing.js';

const VIEWS = [['plant', 'Plant'], ['review', 'Review'], ['register', 'Register'], ['briefing', 'Shift briefing'], ['setup', 'Setup']];
const RANK = { critical: 3, high: 2, watch: 1 };

export default function App() {
  const app = useStopgap();
  const { state, error, notice, setNotice, act, reload } = app;
  const [view, setView] = useState('plant');
  const [scan, setScan] = useState(null);

  if (error) return <p className="error page">{error}</p>;
  if (!state) return <p className="page muted" role="status">Loading the plant…</p>;

  const candidates = state.items.filter((i) => i.status === 'candidate')
    .sort((a, b) => (RANK[b.preview[0]?.level] || 0) - (RANK[a.preview[0]?.level] || 0) || b.score - a.score);

  async function runScan() {
    setNotice('');
    let token = null;
    const total = { checked: 0, found: 0 };
    setScan(total);
    try {
      do {
        const r = await call('scanPage', { token });
        total.checked += r.checked; total.found += r.found; token = r.next;
        setScan({ ...total });
        await reload(r.ids);
      } while (token);
      setNotice(`Scan finished. ${count(total.checked, 'ticket')} checked, ${total.found} waiting for review.`);
    } finally { setScan(null); }
  }

  const scanButton = <Action run={runScan} disabled={Boolean(scan)}>{scan ? `${scan.checked} tickets checked…` : 'Scan Jira'}</Action>;
  const empty = !state.items.length && !state.plant.equipment.length;

  return (
    <div className="page">
      <header>
        <nav aria-label="Stopgap">
          {VIEWS.map(([key, label]) => (
            <button key={key} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => { setView(key); setNotice(''); }}>
              {label}{key === 'review' && candidates.length > 0 && <span className="badge">{candidates.length}</span>}
            </button>
          ))}
        </nav>
        {!empty && scanButton}
      </header>
      {notice && <p className="notice" role="status">{notice}</p>}

      {empty && view !== 'setup' ? (
        <section className="empty">
          <h1>Find the temporary fixes nobody removed</h1>
          <p>Stopgap reads your Jira tickets for bypasses, silenced alarms and temporary repairs. You confirm which ones are still in place.</p>
          <div className="row">{scanButton}</div>
          {state.admin && <LoadSample act={act} />}
        </section>
      ) : (
        <>
          {view === 'plant' && <Plant state={state} act={act} onReview={() => setView('review')} waiting={candidates} />}
          {view === 'review' && <Review state={state} act={act} candidates={candidates} />}
          {view === 'register' && <Register state={state} act={act} />}
          {view === 'briefing' && <Briefing state={state} />}
          {view === 'setup' && <Setup state={state} act={act} />}
        </>
      )}
    </div>
  );
}

function Plant({ state, act, onReview, waiting }) {
  const [tag, setTag] = useState(null);
  const [combo, setCombo] = useState(null);
  const [layout, setLayout] = useState(null);
  const b = briefingData(state);
  const byId = useMemo(() => new Map(state.items.map((i) => [i.id, i])), [state.items]);
  const plant = layout || state.plant;
  const unit = plant.equipment.find((e) => e.tag === tag);
  const onUnit = state.items.filter((i) => i.status === 'active' && i.equipment === tag);
  const combos = tag ? state.combos.filter((c) => c.where.includes(tag)) : state.combos;
  const hidden = waiting.filter((i) => i.preview[0]);

  if (!plant.equipment.length) return <p className="muted">No equipment yet. Confirm an item in Review, or add equipment in Setup.</p>;

  return (
    <div className="plant">
      <section className="canvas">
        <p className="lead">{count(b.total, 'temporary change')} in place. <strong className={b.overdue.length ? 'bad' : ''}>{b.overdue.length} past the end date.</strong></p>
        <PlantMap plant={plant} status={state.equipment} items={state.items} combos={state.combos} selected={tag}
          focus={combo?.where} onSelect={(t) => { setTag(t); setCombo(null); }} arranging={Boolean(layout)}
          onMove={(t, p) => setLayout((l) => ({ ...l, equipment: l.equipment.map((e) => (e.tag === t ? { ...e, ...p } : e)) }))} />
        <div className="legend">
          <span><i className="swatch ok" />On time</span><span><i className="swatch due" />Ends within 7 days</span><span><i className="swatch overdue" />Past the end date</span>
          {state.admin && (layout
            ? <span className="row"><Action kind="small primary" run={async () => { await act('savePlant', layout, 'Layout saved.'); setLayout(null); }}>Save layout</Action><button type="button" className="btn small" onClick={() => setLayout(null)}>Cancel</button></span>
            : <button type="button" className="btn small" onClick={() => { setLayout(state.plant); setTag(null); }}>Arrange map</button>)}
        </div>
      </section>
      <aside>
        {tag && (
          <div className="aside-head">
            <div><h2>{tag}</h2>{unit?.name && <p className="muted">{unit.name}</p>}</div>
            <button type="button" className="btn small" onClick={() => setTag(null)}>Show all</button>
          </div>
        )}
        {(combos.length > 0 || !tag) && <h3>Combinations to check</h3>}
        {!combos.length && !tag && <p className="muted">None found by the current rules.</p>}
        {combos.map((c) => (
          <article key={c.id} className={`combo ${c.level}`} onMouseEnter={() => setCombo(c)} onMouseLeave={() => setCombo(null)}>
            <p className="combo-head"><Level level={c.level} /><span>{c.where.join(' and ')}</span></p>
            <h4>{c.title}</h4>
            <p>{c.why}</p>
            <ul>{c.itemIds.map((id) => { const i = byId.get(id); return <li key={id}><Ticket item={i} /> {state.types[i?.type]} <Due item={i || {}} /></li>; })}</ul>
            <p className="muted">{c.factors.join('. ')}.</p>
          </article>
        ))}
        {!tag && hidden.length > 0 && (
          <div className="callout">
            <p>{count(hidden.length, 'ticket')} waiting for review would add a combination here if confirmed.</p>
            <button type="button" className="btn primary" onClick={onReview}>Review them</button>
          </div>
        )}
        {tag && <h3>Temporary changes</h3>}
        {tag && !onUnit.length && <p className="muted">None in place.</p>}
        {tag && onUnit.map((i) => <ItemCard key={i.id} item={i} state={state} act={act} />)}
      </aside>
    </div>
  );
}

function Review({ state, act, candidates }) {
  if (!candidates.length) return <p className="muted">Nothing is waiting for review. Scan Jira to look again.</p>;
  return (
    <section className="review">
      <p className="lead">These tickets suggest something temporary was installed. Is it still in place?</p>
      {candidates.map((i) => <ReviewCard key={i.id} item={i} state={state} act={act} />)}
    </section>
  );
}

const STATUS = { active: 'In place', removed: 'Removed', permanent: 'Made permanent', dismissed: 'Not temporary' };

function Register({ state, act }) {
  const [filter, setFilter] = useState('active');
  const [openId, setOpenId] = useState(null);
  const list = state.items.filter((i) => i.status === filter).sort((a, b) => (a.expiresAt || '').localeCompare(b.expiresAt || ''));
  return (
    <section>
      <div className="filters" role="group" aria-label="Status">
        {Object.entries(STATUS).map(([k, label]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}
      </div>
      {!list.length ? <p className="muted">No items here.</p> : (
        <div className="scroll">
          <table>
            <thead><tr><th>Equipment</th><th>Change</th><th>Ticket</th><th>Owner</th><th>In place since</th><th>End date</th><th><span className="sr">Details</span></th></tr></thead>
            <tbody>
              {list.map((i) => (
                <React.Fragment key={i.id}>
                  <tr>
                    <td><strong>{i.equipment || '—'}</strong></td><td>{state.types[i.type]}</td>
                    <td><Ticket item={i} /> {i.summary}</td><td>{i.owner?.displayName}</td><td>{fmtDate(i.installedAt)}</td>
                    <td>{fmtDate(i.expiresAt)} <Due item={i} /></td>
                    <td>{!i.hidden && <button type="button" className="btn small" aria-expanded={openId === i.id} onClick={() => setOpenId(openId === i.id ? null : i.id)}>{openId === i.id ? 'Close' : 'Open'}</button>}</td>
                  </tr>
                  {openId === i.id && <tr><td colSpan="7"><ItemCard item={i} state={state} act={act} history /></td></tr>}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Briefing({ state }) {
  const b = briefingData(state);
  const [spaces, setSpaces] = useState(null);
  const [spaceId, setSpaceId] = useState('');
  const [url, setUrl] = useState('');
  const list = (title, items) => items.length > 0 && (
    <><h3>{title}</h3><ul className="brief-list">{items.map((i) => <li key={i.id}><strong>{i.equipment}</strong><span>{state.types[i.type]}. <Ticket item={i} /> {i.summary}</span><span>{i.owner?.displayName}</span><Due item={i} /></li>)}</ul></>
  );
  return (
    <section className="briefing">
      <h1>Shift briefing</h1>
      <p className="lead">{fmtDate(state.today)}. {briefingLead(b)}</p>
      <h3>Combinations to check</h3>
      {!b.combos.length && <p>None found by the current rules.</p>}
      {b.combos.map((c) => (
        <div key={c.id} className="brief-combo"><p><Level level={c.level} /> <strong>{c.where.join(' and ')}: {c.title}</strong></p><p>{c.why}</p><p>{c.items.map((i, n) => <React.Fragment key={c.itemIds[n]}>{n > 0 && ', '}<Ticket item={i} /></React.Fragment>)}</p></div>
      ))}
      {list('Past the end date', b.overdue)}
      {list('Ending within 7 days', b.due)}
      {list('Other temporary changes', b.ok)}
      <p className="muted">{DISCLAIMER}</p>
      <div className="publish">
        {url ? <button type="button" className="btn" onClick={() => router.open(url)}>Open the Confluence page</button>
          : spaces ? (
            <><select aria-label="Confluence space" value={spaceId} onChange={(e) => setSpaceId(e.target.value)}><option value="">Choose a space</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <Action kind="primary" disabled={!spaceId} run={async () => setUrl((await call('publishBriefing', { spaceId })).url)}>Publish page</Action></>
          ) : <Action run={async () => { try { setSpaces(await call('spaces')); } catch { throw new Error('Confluence is not available. An admin can connect it to Stopgap in Jira app settings.'); } }}>Publish to Confluence</Action>}
      </div>
    </section>
  );
}
