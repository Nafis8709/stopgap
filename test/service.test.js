const test = require('node:test');
const assert = require('node:assert/strict');
const { createService } = require('../src/service.js');
const { briefingHtml } = require('../src/briefing.js');
const { fakeBackend } = require('../static/app/dev/fake.js');

const NOW = () => new Date('2026-12-20T09:00:00Z');
async function loaded(options) {
  const f = fakeBackend(options);
  const s = createService({ ...f, now: NOW });
  await s.loadSample({ projectKey: 'PLANT' });
  await s.finishSample();
  const find = async (text) => (await s.getState()).items.find((i) => i.summary?.includes(text));
  return { f, s, find };
}
const owner = { accountId: 'u2', displayName: 'Priya Nair' };

test('sample: the scan finds the hidden ones and leaves ordinary work alone', async () => {
  const { s } = await loaded();
  const st = await s.getState();
  assert.equal(st.items.filter((i) => i.status === 'active').length, 6);
  assert.equal(st.items.filter((i) => i.status === 'candidate').length, 4);
  assert.ok(!st.items.some((i) => /bearing|handrails/.test(i.summary)));
  assert.equal(st.items.find((i) => i.summary.includes('E-101 drain')).confidence, 'low');
});

test('a scan finds every sample ticket that describes a temporary change', async () => {
  const f = fakeBackend();
  const s = createService({ ...f, now: NOW });
  await s.loadSample({ projectKey: 'PLANT' });
  assert.equal((await s.scanPage()).found, 10);
});

test('confirming the silenced alarm reveals the critical combination it was previewed to cause', async () => {
  const { s, find } = await loaded();
  const c = await find('noise complaint');
  assert.equal(c.done, true);
  assert.equal(c.preview[0].level, 'critical');
  const critical = async () => (await s.getState()).combos.filter((x) => x.level === 'critical');
  const before = (await critical()).length;
  await s.confirm({ id: c.id, rev: c.rev, type: c.type, equipment: c.equipment, owner, expiresAt: '2026-12-27' });
  const after = await critical();
  assert.equal(after.length, before + 1);
  assert.ok(after.some((x) => x.where.join() === 'R-201'));
});

test('confirm rejects missing or unsafe input', async () => {
  const { s, find } = await loaded();
  const c = await find('noise complaint');
  const base = { id: c.id, rev: c.rev, type: 'alarm', equipment: 'R-201', owner, expiresAt: '2026-12-27' };
  for (const [bad, msg] of [[{ expiresAt: '' }, /end date/], [{ expiresAt: '2026-12-01' }, /today or later/], [{ expiresAt: '2029-01-01' }, /within a year/], [{ equipment: 'x' }, /tag/], [{ owner: null }, /owner/], [{ type: 'constructor' }, /type/], [{ rev: 99 }, /Someone else/]]) {
    await assert.rejects(s.confirm({ ...base, ...bad }), msg);
  }
});

test('nobody can approve their own extension while the second-person rule is on', async () => {
  const { f, s, find } = await loaded();
  const i = await find('dripping');
  await s.request({ id: i.id, rev: i.rev, kind: 'extend', expiresAt: '2027-01-20', reason: 'Elbow on order' });
  await assert.rejects(s.decide({ id: i.id, approve: true }), /different person/);
  const other = createService({ ...f, me: owner, now: NOW });
  await other.decide({ id: i.id, approve: true });
  assert.equal((await find('dripping')).expiresAt, '2027-01-20');
});

test('the waiting sample request can be approved straight away', async () => {
  const { s, find } = await loaded();
  const i = await find('motor burnt');
  assert.equal(i.canDecide, true);
  await s.decide({ id: i.id, rev: i.rev, approve: true });
  assert.equal((await find('motor burnt')).pending, null);
});

test('removal needs a check note and clears the combination', async () => {
  const { s, find } = await loaded();
  const i = await find('dripping');
  assert.ok((await s.getState()).combos.some((c) => c.itemIds.includes(i.id)));
  await assert.rejects(s.remove({ id: i.id, note: ' ' }), /checked/);
  await s.remove({ id: i.id, note: 'Elbow replaced, pressure tested' });
  assert.ok(!(await s.getState()).combos.some((c) => c.itemIds.includes(i.id)));
});

test('restricted tickets keep the hazard visible but none of the ticket', async () => {
  const { f, s, find } = await loaded();
  const i = await find('dripping');
  f.state.hidden.add(i.id);
  const st = await s.getState();
  assert.equal(st.items.find((x) => x.id === i.id).hidden, true);
  for (const text of [JSON.stringify(st), briefingHtml(st), JSON.stringify(await s.agentSummary())]) {
    for (const secret of ['dripping', 'cracked elbow', i.key]) assert.ok(!text.includes(secret), secret);
  }
});

test('a restricted candidate is not revealed at all', async () => {
  const { f, s, find } = await loaded();
  const i = await find('noise complaint');
  f.state.hidden.add(i.id);
  assert.ok(!(await s.getState()).items.some((x) => x.id === i.id));
});

test('people without edit permission cannot decide, non-admins cannot change setup', async () => {
  const { f, s, find } = await loaded();
  const i = await find('dripping');
  f.state.noEdit.add(i.id);
  await assert.rejects(s.remove({ id: i.id, note: 'x' }), /permission/);
  f.state.admin = false;
  await assert.rejects(s.savePlant({ equipment: [] }), /admin/);
  await assert.rejects(s.saveSettings({}), /admin/);
  await assert.rejects(s.clearSample(), /admin/);
});

test('rescanning never overwrites a decision', async () => {
  const { s, find } = await loaded();
  const a = await find('noise complaint');
  await s.dismiss({ id: a.id, rev: a.rev });
  await s.scanPage();
  assert.equal((await find('noise complaint')).status, 'dismissed');
  assert.equal((await find('dripping')).status, 'active');
});

test('a bad scan filter is refused before it is saved', async () => {
  const { s } = await loaded();
  await assert.rejects(s.saveSettings({ scope: 'BAD' }), /does not accept/);
  await assert.rejects(s.saveSettings({ scope: 'project = A order by key' }), /order by/);
  assert.equal((await s.getState()).settings.scope, '');
});

test('clean-up removes every sample ticket and the sample plant', async () => {
  const { f, s } = await loaded();
  await s.clearSample();
  const st = await s.getState();
  assert.equal(f.issues.size, 0);
  assert.equal(st.items.length, 0);
  assert.equal(st.plant.equipment.length, 0);
  assert.equal(st.hasSample, false);
});

test('a sample load that was cut off carries on without making the tickets twice', async () => {
  const f = fakeBackend();
  const s = createService({ ...f, now: NOW });
  const first = await s.loadSample({ projectKey: 'PLANT' });
  const again = await s.loadSample({ projectKey: 'PLANT' });
  assert.deepEqual(again.ids, first.ids);
  assert.equal(f.issues.size, 12);
  await s.finishSample();
  assert.equal((await s.getState()).items.length, 10);
  await assert.rejects(s.loadSample({ projectKey: 'PLANT' }), /already loaded/);
  await assert.rejects(s.finishSample(), /no sample plant/);
  await s.clearSample();
  assert.equal(f.issues.size, 0);
});

test('owners are told once when a real item passes its end date', async () => {
  const f = fakeBackend();
  const [id] = await f.jira.create('OPS', [{ summary: 'Fix', description: 'Temporary hose fitted on P-900.' }]);
  let clock = NOW();
  const s = createService({ ...f, now: () => clock });
  await s.scanPage();
  await s.confirm({ id, type: 'containment', equipment: 'P-900', owner, expiresAt: '2026-12-21' });
  clock = new Date('2026-12-23T00:00:00Z');
  assert.equal((await s.daily()).notified, 1);
  assert.equal((await s.daily()).notified, 0);
  assert.equal(f.state.comments.filter((c) => c.text.includes('passed its end date')).length, 1);
});

test('a closed account is erased from every record, and a renamed one is updated', async () => {
  const f = fakeBackend();
  const [id] = await f.jira.create('OPS', [{ summary: 'Fix', description: 'Temporary hose fitted on P-900.' }]);
  let answer = [];
  const asked = [];
  const privacy = { report: async (a) => { asked.push(...a); return answer; }, nameOf: async () => 'Priya Shah' };
  const s = createService({ ...f, privacy, now: NOW });
  await s.scanPage();
  await s.confirm({ id, type: 'containment', equipment: 'P-900', owner, expiresAt: '2026-12-30' });
  answer = [{ accountId: 'u2', status: 'updated' }, { accountId: 'u1', status: 'closed' }];
  assert.equal((await s.daily()).people, 2);
  assert.deepEqual(asked.map((a) => a.accountId).sort(), ['u1', 'u2']);
  const kept = JSON.stringify([...f.data]);
  assert.ok(!kept.includes('Alex Morgan') && !kept.includes('"u1"'));
  assert.equal((await s.getState()).items[0].owner.displayName, 'Priya Shah');
  await createService({ ...f, now: NOW, privacy: { report: async () => { throw new Error('down'); } } }).daily();
});

test('the Confluence page escapes ticket text', async () => {
  const { f, s } = await loaded();
  [...f.issues.values()][0].summary = '<script>alert(1)</script>';
  assert.ok(!briefingHtml(await s.getState()).includes('<script>'));
});

test('a ticket can be added by hand, and a rescan keeps it', async () => {
  const f = fakeBackend();
  const s = createService({ ...f, now: NOW });
  const [id] = await f.jira.create('OPS', [{ summary: 'Odd one', description: 'See shift log.' }]);
  await s.addIssue({ id });
  await s.scanPage();
  assert.equal((await s.getState()).items[0].status, 'candidate');
});
