import React, { useEffect, useState } from 'react';
import { router } from '@forge/bridge';
import { call } from './state.js';
import { Action, Field, Level } from './ui.jsx';
import { LEVELS } from '../../../src/engine/risk.js';

export function LoadSample({ act }) {
  const [projects, setProjects] = useState(null);
  const [key, setKey] = useState('');
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    setProjects(null);
    try {
      const found = await call('projects');
      setProjects(found);
      setKey(found[0]?.key || '');
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { load(); }, []);
  return (
    <div className="card sample">
      <h3>Try it with a sample plant</h3>
      <p>This creates 12 tickets in the project you choose. You can delete them again in Setup.</p>
      {failed ? (
        <div className="row"><p className="muted">Could not load your Jira projects.</p><Action run={load}>Try again</Action></div>
      ) : !projects ? <p className="muted" role="status">Loading your projects…</p> : !projects.length ? (
        <>
          <p className="muted">You need a Jira project where you can create tickets. Any type works.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => router.open('/jira/projects')}>Create a project in Jira</button>
            <Action run={load}>Check again</Action>
          </div>
        </>
      ) : (
        <div className="row">
          <select aria-label="Project for sample tickets" value={key} onChange={(e) => setKey(e.target.value)}>{projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}</select>
          <Action kind="primary" disabled={!key} run={async () => { await call('loadSample', { projectKey: key }); await act('finishSample', {}, 'Sample plant loaded. Four tickets are waiting in Review.'); }}>Load sample plant</Action>
        </div>
      )}
    </div>
  );
}

export default function Setup({ state, act }) {
  const [scope, setScope] = useState(state.settings.scope);
  const [second, setSecond] = useState(state.settings.secondPerson);
  const [off, setOff] = useState(state.settings.disabledRules);
  const [equipment, setEquipment] = useState(state.plant.equipment);
  const [links, setLinks] = useState(state.plant.links);
  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sure, setSure] = useState(false);

  // Loading or deleting the sample changes the plant underneath this form.
  useEffect(() => { setEquipment(state.plant.equipment); setLinks(state.plant.links); }, [state.plant]);

  if (!state.admin) return <p className="muted">Only a Jira admin can change the setup.</p>;

  const addUnit = () => {
    const t = tag.trim().toUpperCase();
    if (!t || equipment.some((e) => e.tag === t)) return;
    const n = equipment.length;
    setEquipment([...equipment, { tag: t, name: name.trim(), x: 90 + (n % 8) * 135, y: 90 + Math.floor(n / 8) * 120 }]);
    setTag(''); setName('');
  };
  const dropUnit = (t) => { setEquipment(equipment.filter((e) => e.tag !== t)); setLinks(links.filter((l) => !l.includes(t))); };
  const options = <><option value="">Choose</option>{equipment.map((e) => <option key={e.tag}>{e.tag}</option>)}</>;

  return (
    <div className="setup">
      <section>
        <h2>Scanning and approval</h2>
        <Field label="Scan filter (JQL, optional)" hint="Limits which tickets are read. Leave empty to scan every project you can see."><input value={scope} onChange={(e) => setScope(e.target.value)} placeholder="project = MAINT" /></Field>
        <label className="check"><input type="checkbox" checked={second} onChange={(e) => setSecond(e.target.checked)} /> A different person must approve extensions and permanent changes</label>
        <h3>Combination rules</h3>
        <p className="muted">These are starting points. Have your process safety engineer check them before you rely on them.</p>
        <ul className="rules">
          {state.rules.map((r) => (
            <li key={r.id}><label className="check"><input type="checkbox" checked={!off.includes(r.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== r.id) : [...off, r.id])} />
              <span><strong>{r.title}</strong> <Level level={LEVELS[r.level]} /><br />{r.why}</span></label></li>
          ))}
        </ul>
        <p className="muted">A change past its end date raises the level by one. Changes on connected equipment count one level lower, and are never critical.</p>
        <Action kind="primary" run={() => act('saveSettings', { scope, secondPerson: second, disabledRules: off }, 'Settings saved.')}>Save settings</Action>
      </section>
      <section>
        <h2>Equipment</h2>
        <p className="muted">Tags found in tickets are added for you. Connect units that can affect each other.</p>
        <div className="row end"><Field label="Tag"><input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="V-101" /></Field><Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Separator" /></Field><button type="button" className="btn" onClick={addUnit}>Add</button></div>
        <ul className="chips">{equipment.map((e) => <li key={e.tag}><strong>{e.tag}</strong> {e.name}<button type="button" aria-label={`Remove ${e.tag}`} onClick={() => dropUnit(e.tag)}>×</button></li>)}</ul>
        <h3>Connections</h3>
        <div className="row end"><Field label="From"><select value={from} onChange={(e) => setFrom(e.target.value)}>{options}</select></Field><Field label="To"><select value={to} onChange={(e) => setTo(e.target.value)}>{options}</select></Field>
          <button type="button" className="btn" disabled={!from || !to || from === to || links.some((l) => l.includes(from) && l.includes(to))} onClick={() => { setLinks([...links, [from, to]]); setFrom(''); setTo(''); }}>Connect</button></div>
        <ul className="chips">{links.map(([a, b]) => <li key={`${a}|${b}`}>{a} to {b}<button type="button" aria-label={`Disconnect ${a} and ${b}`} onClick={() => setLinks(links.filter((l) => !(l[0] === a && l[1] === b)))}>×</button></li>)}</ul>
        <Action kind="primary" run={() => act('savePlant', { equipment, links }, 'Equipment saved.')}>Save equipment</Action>
      </section>
      <section>
        <h2>Sample data</h2>
        {!state.hasSample ? <LoadSample act={act} /> : !sure ? <button type="button" className="btn" onClick={() => setSure(true)}>Delete sample data</button> : (
          <div className="callout"><p>This permanently deletes the sample tickets from Jira.</p><div className="row"><Action kind="danger" run={async () => { await act('clearSample', {}, 'Sample data deleted.'); setSure(false); }}>Delete sample tickets</Action><button type="button" className="btn" onClick={() => setSure(false)}>Cancel</button></div></div>
        )}
      </section>
    </div>
  );
}
