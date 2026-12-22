// All app behaviour. Jira, Confluence, storage and the clock are passed in, so
// the local preview and the tests run exactly what is deployed.
import { detect, buildJql, kindOf, TYPES } from './engine/detect.js';
import { findCombinations, previewCombinations, equipmentState, timing, RULES, addDays } from './engine/risk.js';
import { SAMPLE_PLANT, SAMPLE_LABEL, sampleTickets } from './sample.js';
import { briefingHtml } from './briefing.js';

export class UserError extends Error {}
const fail = (message) => { throw new UserError(message); };

const DEFAULTS = { scope: '', secondPerson: true, disabledRules: [], lastScan: null };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const TAG = /^[A-Z]{1,4}-\d{2,4}[A-Z]?$/;
const clean = (v, max = 500) => String(v ?? '').trim().slice(0, max);

export function createService({ store, jira, confluence, privacy, me, now = () => new Date() }) {
  const today = () => now().toISOString().slice(0, 10);
  const settings = async () => ({ ...DEFAULTS, ...(await store.get('settings')) });
  const plant = async () => (await store.get('plant')) || { equipment: [], links: [] };
  const keyOf = (id) => `item:${id}`;

  // Listing is eventually consistent, so items the caller just touched are read again by key.
  async function allItems(fresh = []) {
    const byId = new Map((await store.list('item:')).map((i) => [i.id, i]));
    await Promise.all([...new Set(fresh)].slice(0, 60).map(async (id) => {
      const item = await store.get(keyOf(id));
      if (item) byId.set(item.id, item); else byId.delete(id);
    }));
    return [...byId.values()];
  }

  async function requireAdmin() {
    if (!(await jira.isAdmin())) fail('Only a Jira admin can change this.');
  }

  async function open(id, rev) {
    const item = await store.get(keyOf(id));
    if (!item) fail('That item no longer exists. Refresh the page.');
    if (!(await jira.canEdit(item.id))) fail('You need permission to edit the Jira ticket to do this.');
    if (rev !== undefined && rev !== item.rev) fail('Someone else just changed this item. Refresh the page and check it again.');
    return item;
  }

  async function save(item, action, note = '') {
    const next = {
      ...item,
      rev: (item.rev || 0) + 1,
      history: [...(item.history || []), { at: now().toISOString(), by: me.displayName, byId: me.accountId, action, note }].slice(-50),
    };
    await store.set(keyOf(item.id), next);
    return next;
  }

  // Jira notes are a record, not the source of truth: the decision stands if one fails.
  async function note(item, text) {
    if (item.sample) return null;
    try { await jira.comment(item.id, text); return null; } catch { return 'Saved, but the note could not be added to the Jira ticket.'; }
  }

  async function addTags(tags) {
    const p = await plant();
    const missing = [...new Set(tags)].filter((t) => TAG.test(t) && !p.equipment.some((e) => e.tag === t));
    if (!missing.length) return;
    missing.forEach((tag) => {
      const n = p.equipment.length;
      p.equipment.push({ tag, name: '', x: 90 + (n % 8) * 135, y: 90 + Math.floor(n / 8) * 120 });
    });
    await store.set('plant', p);
  }

  async function record(issue, extra = {}) {
    const found = detect(issue);
    const existing = await store.get(keyOf(issue.id));
    if (existing && existing.status !== 'candidate') return null;
    if (existing?.manual) return null;
    if (!found) {
      if (existing) await store.delete(keyOf(issue.id));
      return null;
    }
    const item = {
      ...existing, id: issue.id, status: 'candidate', rev: existing?.rev || 1,
      type: found.type, equipment: found.equipment[0] || null, otherEquipment: found.equipment.slice(1), instruments: found.instruments,
      score: found.score, confidence: found.confidence, reasons: found.reasons, evidence: found.evidence,
      installedAt: found.installedAt, installedFrom: found.installedFrom,
      owner: existing?.owner || issue.assignee || issue.reporter || null, expiresAt: null, pending: null,
      history: existing?.history || [], ...extra,
    };
    await store.set(keyOf(issue.id), item);
    return item;
  }

  async function getState({ fresh = [] } = {}) {
    const [items, p, s, admin, sample] = await Promise.all([allItems(fresh), plant(), settings(), jira.isAdmin(), store.get('sample')]);
    const issues = await jira.fetch(items.map((i) => i.id));
    const t = today();
    const combos = findCombinations(items, p, t, s.disabledRules);
    const view = items.filter((i) => issues.has(i.id) || i.status === 'active').map((i) => {
      const issue = issues.get(i.id);
      const base = { id: i.id, rev: i.rev, status: i.status, type: i.type, equipment: i.equipment, expiresAt: i.expiresAt, installedAt: i.installedAt, ...timing(i, t) };
      // The hazard is shown to everyone; the ticket behind it only to people Jira lets in.
      if (!issue) return { ...base, hidden: true };
      return {
        ...i, ...base, key: issue.key, summary: issue.summary, done: issue.done,
        preview: i.status === 'candidate' && i.equipment ? previewCombinations(i, items, p, t, s.disabledRules) : [],
        canDecide: Boolean(i.pending) && (!s.secondPerson || i.pending.by.accountId !== me.accountId),
      };
    });
    return {
      today: t, me, admin, settings: s, plant: { ...p, equipment: p.equipment.map((e) => ({ ...e, kind: kindOf(e.tag) })) },
      items: view, combos, equipment: equipmentState(items, combos, t), types: TYPES, rules: RULES,
      hasSample: Boolean(sample?.ids?.length),
    };
  }

  async function scanPage({ token } = {}) {
    const s = await settings();
    let page;
    try { page = await jira.search(buildJql(s.scope), token); } catch (e) {
      fail(s.scope ? 'Jira could not run the scan. Check the scan filter in Setup.' : `Jira could not run the scan. ${e.message}`);
    }
    const saved = (await Promise.all(page.issues.map((i) => record(i)))).filter(Boolean);
    await addTags(saved.map((i) => i.equipment).filter(Boolean));
    if (!page.next) await store.set('settings', { ...s, lastScan: now().toISOString() });
    return { checked: page.issues.length, found: saved.length, ids: saved.map((i) => i.id), next: page.next || null };
  }

  /** From the ticket itself: someone knows it is temporary even if the wording does not say so. */
  async function addIssue({ id }) {
    const issue = (await jira.fetch([String(id)])).get(String(id));
    if (!issue || !(await jira.canEdit(issue.id))) fail('You need permission to edit the Jira ticket to do this.');
    if (await store.get(keyOf(issue.id))) return { ids: [issue.id] };
    const item = await record(issue);
    if (item) { if (item.equipment) await addTags([item.equipment]); return { ids: [issue.id] }; }
    await save({
      id: issue.id, status: 'candidate', manual: true, type: 'bypass', equipment: null, score: 60, confidence: 'medium',
      reasons: ['Added by hand'], evidence: null, installedAt: (issue.created || '').slice(0, 10), installedFrom: 'created',
      owner: issue.assignee || issue.reporter || null, expiresAt: null, pending: null,
    }, 'Added from the ticket');
    return { ids: [issue.id] };
  }

  function checkDate(value) {
    if (!ISO.test(value || '') || Number.isNaN(Date.parse(value))) fail('Choose an end date.');
    if (value < today()) fail('The end date must be today or later.');
    if (value > addDays(today(), 366)) fail('The end date must be within a year. If it needs longer, it is not temporary.');
    return value;
  }

  async function confirm({ id, rev, type, equipment, owner, expiresAt }) {
    const item = await open(id, rev);
    if (item.status !== 'candidate') fail('This item has already been reviewed.');
    if (!Object.hasOwn(TYPES, type)) fail('Choose the type of change.');
    const tag = clean(equipment, 10).toUpperCase();
    if (!TAG.test(tag)) fail('Enter an equipment tag such as V-101.');
    if (!owner?.accountId) fail('Choose an owner.');
    checkDate(expiresAt);
    await addTags([tag]);
    const next = await save({ ...item, status: 'active', type, equipment: tag, expiresAt, owner: { accountId: owner.accountId, displayName: clean(owner.displayName, 100) } }, 'Confirmed', `End date ${expiresAt}`);
    const warning = await note(next, `Stopgap: confirmed as a temporary change on ${tag} (${TYPES[type]}). Owner: ${next.owner.displayName}. End date: ${expiresAt}.`);
    return { ids: [id], warning };
  }

  async function dismiss({ id, rev, reason }) {
    const item = await open(id, rev);
    if (item.status !== 'candidate') fail('This item has already been reviewed.');
    await save({ ...item, status: 'dismissed' }, 'Marked as not temporary', clean(reason));
    return { ids: [id] };
  }

  async function restore({ id, rev }) {
    const item = await open(id, rev);
    if (item.status !== 'dismissed') fail('Only dismissed items can be moved back to review.');
    await save({ ...item, status: 'candidate' }, 'Moved back to review');
    return { ids: [id] };
  }

  async function remove({ id, rev, note: how }) {
    const item = await open(id, rev);
    if (item.status !== 'active') fail('This item is not in place.');
    const text = clean(how);
    if (!text) fail('Say how the removal was checked.');
    const next = await save({ ...item, status: 'removed', pending: null }, 'Removed', text);
    return { ids: [id], warning: await note(next, `Stopgap: temporary change on ${item.equipment} removed. Check: ${text}`) };
  }

  async function request({ id, rev, kind, expiresAt, reason }) {
    const item = await open(id, rev);
    if (item.status !== 'active') fail('This item is not in place.');
    if (item.pending) fail('A request is already waiting for a decision.');
    if (!['extend', 'permanent'].includes(kind)) fail('Unknown request.');
    const why = clean(reason);
    if (!why) fail('Give a reason.');
    if (kind === 'extend' && checkDate(expiresAt) <= item.expiresAt) fail('The new end date must be later than the current one.');
    await save({ ...item, pending: { kind, expiresAt: kind === 'extend' ? expiresAt : null, reason: why, by: me, at: now().toISOString() } },
      kind === 'extend' ? `Asked to extend to ${expiresAt}` : 'Asked to make permanent', why);
    return { ids: [id] };
  }

  async function decide({ id, rev, approve, note: text }) {
    const item = await open(id, rev);
    if (item.status !== 'active' || !item.pending) fail('There is no request waiting for a decision.');
    const s = await settings();
    if (s.secondPerson && item.pending.by.accountId === me.accountId) fail('A different person must approve your request.');
    const { kind, expiresAt, by } = item.pending;
    const what = kind === 'extend' ? `extension to ${expiresAt}` : 'change to permanent';
    let next = { ...item, pending: null };
    if (approve && kind === 'extend') next = { ...next, expiresAt: checkDate(expiresAt), extensions: (item.extensions || 0) + 1 };
    if (approve && kind === 'permanent') next.status = 'permanent';
    next = await save(next, `${approve ? 'Approved' : 'Declined'} ${what}`, clean(text));
    return { ids: [id], warning: await note(next, `Stopgap: ${what} ${approve ? 'approved' : 'declined'} on ${item.equipment}. Requested by ${by.displayName}.`) };
  }

  async function savePlant({ equipment, links }) {
    await requireAdmin();
    const seen = new Set();
    const list = (equipment || []).slice(0, 300).map((e) => {
      const tag = clean(e.tag, 10).toUpperCase();
      if (!TAG.test(tag)) fail(`"${tag}" is not a valid tag. Use a form such as V-101.`);
      if (seen.has(tag)) fail(`${tag} is listed twice.`);
      seen.add(tag);
      return { tag, name: clean(e.name, 40), x: Math.round(Number(e.x) || 0), y: Math.round(Number(e.y) || 0) };
    });
    const pairs = new Map();
    for (const [a, b] of links || []) if (a !== b && seen.has(a) && seen.has(b)) pairs.set([a, b].sort().join('|'), [a, b]);
    await store.set('plant', { equipment: list, links: [...pairs.values()].slice(0, 1000) });
    return {};
  }

  async function saveSettings({ scope, secondPerson, disabledRules }) {
    await requireAdmin();
    const next = {
      ...(await settings()), scope: clean(scope, 1000), secondPerson: Boolean(secondPerson),
      disabledRules: (disabledRules || []).filter((r) => RULES.some((x) => x.id === r)),
    };
    if (next.scope) {
      if (/\border\s+by\b/i.test(next.scope)) fail('Leave "order by" out of the scan filter.');
      try { await jira.search(buildJql(next.scope), null, 1); } catch { fail('Jira does not accept that scan filter. Check the JQL.'); }
    }
    await store.set('settings', next);
    return {};
  }

  async function loadSample({ projectKey }) {
    await requireAdmin();
    const started = await store.get('sample');
    if (started?.ids?.length) {
      // A first attempt created the tickets but did not finish: carry on with those.
      if (started.day) return { ids: started.ids };
      fail('The sample plant is already loaded.');
    }
    const day = today();
    const tickets = sampleTickets(day);
    const ids = await jira.create(clean(projectKey, 20), tickets.map((x) => ({ summary: x.summary, description: x.description, label: SAMPLE_LABEL })));
    // Remember the ids before anything else can fail, so clean-up always works.
    await store.set('sample', { ids, plant: await plant(), day });
    return { ids };
  }

  // A request may run for 25 seconds at most, and creating tickets can use much of that.
  async function finishSample() {
    await requireAdmin();
    const sample = await store.get('sample');
    if (!sample?.day) fail('There is no sample plant to set up.');
    const { ids, plant: before } = sample;
    const tickets = sampleTickets(sample.day);
    await Promise.all(tickets.map((x, n) => (x.done ? jira.close(ids[n]).catch(() => {}) : null)));
    const merged = new Map([...before.equipment, ...SAMPLE_PLANT.equipment].map((e) => [e.tag, e]));
    await store.set('plant', { equipment: [...merged.values()], links: [...before.links, ...SAMPLE_PLANT.links] });
    const issues = await jira.fetch(ids);
    await Promise.all(ids.map(async (id, n) => {
      const item = issues.has(id) && (await record(issues.get(id), { sample: true, owner: me }));
      const c = tickets[n].confirm;
      if (!item || !c) return;
      const pending = c.extendTo ? { kind: 'extend', expiresAt: c.extendTo, reason: c.reason, by: { accountId: 'sample', displayName: 'Sam Reyes (sample)' }, at: now().toISOString() } : null;
      await save({ ...item, status: 'active', expiresAt: c.expiresAt, pending }, 'Confirmed as sample data');
    }));
    await store.set('sample', { ids, plant: before });
    return { ids };
  }

  async function clearSample() {
    await requireAdmin();
    const sample = await store.get('sample');
    if (!sample?.ids?.length) fail('There is no sample data to remove.');
    const left = [];
    for (let n = 0; n < sample.ids.length; n += 4) {
      await Promise.all(sample.ids.slice(n, n + 4).map(async (id) => {
        try { await jira.deleteSample(id, SAMPLE_LABEL); await store.delete(keyOf(id)); } catch { left.push(id); }
      }));
    }
    if (left.length) {
      await store.set('sample', { ...sample, ids: left });
      fail(`${left.length} sample tickets could not be deleted. You may not have permission to delete tickets in that project.`);
    }
    // Keep equipment that real items have started using.
    const used = new Set((await allItems(sample.ids)).map((i) => i.equipment));
    const current = await plant();
    const wasThere = new Set(sample.plant.equipment.map((e) => e.tag));
    const sampleTags = new Set(SAMPLE_PLANT.equipment.map((e) => e.tag));
    const equipment = current.equipment.filter((e) => wasThere.has(e.tag) || !sampleTags.has(e.tag) || used.has(e.tag));
    const tags = new Set(equipment.map((e) => e.tag));
    await store.set('plant', { equipment, links: current.links.filter(([a, b]) => tags.has(a) && tags.has(b)) });
    await store.delete('sample');
    return { ids: sample.ids };
  }

  async function publishBriefing({ spaceId }) {
    if (!spaceId) fail('Choose a Confluence space.');
    const state = await getState();
    return { url: await confluence.createPage(String(spaceId), `Shift briefing ${now().toISOString().slice(0, 19).replace('T', ' ')} UTC`, briefingHtml(state)) };
  }

  /** Daily, as the app: look for new candidates and tell owners once when an end date passes. */
  /** Names are kept with account ids, so Atlassian must be asked whether an account was closed or renamed. */
  async function refreshPeople() {
    const items = await allItems();
    const idsIn = (i) => [i.owner?.accountId, i.pending?.by?.accountId, ...(i.history || []).map((h) => h.byId)].filter((id) => id && id !== 'sample');
    const ids = [...new Set(items.flatMap(idsIn))];
    if (!ids.length) return 0;
    const checked = (await store.get('people')) || {};
    const at = now().toISOString();
    const updates = await privacy.report(ids.map((accountId) => ({ accountId, updatedAt: checked[accountId] || at })));
    const names = new Map();
    for (const u of updates) names.set(u.accountId, u.status === 'closed' ? null : await privacy.nameOf(u.accountId));
    const fix = (p) => (!p || !names.has(p.accountId) ? p : names.get(p.accountId) ? { ...p, displayName: names.get(p.accountId) } : { accountId: null, displayName: 'Former user' });
    for (const item of items.filter((i) => idsIn(i).some((id) => names.has(id)))) {
      const history = (item.history || []).map((h) => { const p = fix({ accountId: h.byId, displayName: h.by }); return { ...h, by: p.displayName, byId: p.accountId }; });
      await store.set(keyOf(item.id), { ...item, rev: (item.rev || 0) + 1, owner: fix(item.owner), pending: item.pending ? { ...item.pending, by: fix(item.pending.by) } : null, history });
    }
    await store.set('people', Object.fromEntries(ids.filter((id) => names.get(id) !== null).map((id) => [id, names.has(id) ? at : checked[id] || at])));
    return ids.length;
  }

  async function daily() {
    const done = { tickets: 0, people: 0, notified: 0 };
    if (privacy) try { done.people = await refreshPeople(); } catch (e) { console.error(`Could not refresh names: ${e.message}`); }
    let token = null;
    let pages = 0;
    do { const r = await scanPage({ token }); token = r.next; pages += 1; done.tickets += r.checked; } while (token && pages < 40);
    for (const item of await allItems()) {
      if (item.sample || timing(item, today()).state !== 'overdue' || item.notifiedFor === item.expiresAt) continue;
      try {
        await jira.comment(item.id, `Stopgap: the temporary change on ${item.equipment} passed its end date (${item.expiresAt}). Remove it, ask for an extension, or ask to make it permanent.`, item.owner);
        const latest = await store.get(keyOf(item.id));
        await store.set(keyOf(item.id), { ...latest, notifiedFor: item.expiresAt });
        done.notified += 1;
      } catch (e) { console.error(`Could not notify for item ${item.id}: ${e.message}`); }
    }
    return done;
  }

  /** Compact, permission-filtered view for the Rovo agent. */
  async function agentSummary({ equipment } = {}) {
    const s = await getState();
    const tag = clean(equipment, 10).toUpperCase();
    const match = (i) => !tag || i.equipment === tag;
    const label = (id) => { const i = s.items.find((x) => x.id === id); return !i || i.hidden ? 'a ticket you cannot open' : i.key; };
    const active = s.items.filter((i) => i.status === 'active' && match(i));
    return {
      today: s.today,
      combinations: s.combos.filter((c) => !tag || c.where.includes(tag)).map((c) => ({ level: c.level, title: c.title, why: c.why, where: c.where, tickets: c.itemIds.map(label) })),
      temporaryChanges: active.slice(0, 50).map((i) => ({ ticket: label(i.id), summary: i.summary, type: TYPES[i.type], equipment: i.equipment, owner: i.owner?.displayName, endDate: i.expiresAt, overdue: i.state === 'overdue' })),
      totalInPlace: active.length,
      waitingForReview: s.items.filter((i) => i.status === 'candidate' && match(i)).length,
    };
  }

  return {
    getState, scanPage, addIssue, confirm, dismiss, restore, remove, request, decide, savePlant, saveSettings, loadSample, finishSample, clearSample, publishBriefing, daily, agentSummary,
    projects: () => jira.projects(),
    users: ({ query, id }) => jira.users(clean(query, 100), id),
    spaces: () => confluence.spaces(),
  };
}
