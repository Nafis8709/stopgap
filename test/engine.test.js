const test = require('node:test');
const assert = require('node:assert/strict');
const { detect, findTags, findDate, adfToText, buildJql, SCAN_TERMS } = require('../src/engine/detect.js');
const { findCombinations, previewCombinations, timing, equipmentState } = require('../src/engine/risk.js');

const d = (description, extra = {}) => detect({ summary: '', description, created: '2026-09-01T10:00:00Z', projectKey: 'OPS', ...extra });

test('detects each type of change', () => {
  assert.equal(d('Low level trip bypassed on V-101 until the new transmitter arrives.').type, 'bypass');
  assert.equal(d('Silenced the high level alarm on TK-301 for now.').type, 'alarm');
  assert.equal(d('Temporary hose fitted on P-204A.').type, 'containment');
  assert.equal(d('LIC-101 left in manual on V-101, temporarily.').type, 'control');
  assert.equal(d('Fitted a loan pump at P-110 pending delivery.').type, 'substitute');
});

test('ignores ordinary work', () => {
  for (const t of ['Replace bearing on P-101.', 'Temperature transmitter on V-101 recalibrated.', 'Website temporarily unavailable.',
    'Do not bypass the interlock on V-101.', 'Painted the hose reel cabinet.', 'Coronary bypass charity run']) {
    assert.equal(d(t), null, t);
  }
});

test('a closed ticket with no removal note scores higher than an open one', () => {
  const t = 'Temporary clamp on E-201.';
  assert.ok(d(t, { done: true }).score > d(t).score);
  assert.equal(d(t, { done: true }).confidence, 'high');
});

test('a later removal note lowers confidence, an earlier one does not', () => {
  const t = 'Trip bypassed on V-101 temporarily.';
  assert.equal(d(t, { comments: [{ body: 'Bypass removed and tested.' }] }).likelyRemoved, true);
  assert.equal(d('Hose removed.', { comments: [{ body: t }] }).likelyRemoved, false);
});

test('tags skip the project key and separate instruments', () => {
  assert.deepEqual(findTags('OPS-101 PSV-12 on V-101 and P-204A', ['OPS']), { equipment: ['V-101', 'P-204A'], instruments: ['PSV-12'] });
  assert.deepEqual(findTags('P-12 seal on V-101', ['P']).equipment, ['V-101']);
});

test('reads clear dates and refuses ambiguous ones', () => {
  assert.equal(findDate('Installed 2026-10-02.'), '2026-10-02');
  assert.equal(findDate('fitted on 2 October 2026'), '2026-10-02');
  assert.equal(findDate('Installed Oct 2, 2026'), '2026-10-02');
  assert.equal(findDate('Installed 02/10/2026'), null);
  assert.equal(findDate('Installed 2026-02-31'), null);
  assert.equal(findDate('Order due 2026-10-02'), null);
});

test('evidence keeps the exact words', () => {
  const e = d('First line.\nTemporary hose fitted on P-204A.').evidence;
  assert.equal(e.before + e.match + e.after, 'Temporary hose fitted on P-204A.');
});

test('reads Jira rich text', () => {
  assert.equal(adfToText({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'B' }] }] }), 'A\nB\n');
});

test('JQL includes the extra scope and stays balanced', () => {
  const q = buildJql('project = OPS');
  assert.ok(q.startsWith('(project = OPS) AND created'));
  assert.equal(q.split('(').length, q.split(')').length);
});

const plant = { links: [['V-101', 'P-101'], ['P-101', 'E-101']] };
const item = (id, type, equipment, expiresAt = '2027-01-30', status = 'active') => ({ id, type, equipment, expiresAt, status });
const today = '2026-12-20';

test('bypass plus silenced alarm on one vessel is critical', () => {
  const [c] = findCombinations([item('1', 'bypass', 'V-101'), item('2', 'alarm', 'V-101')], plant, today);
  assert.equal(c.level, 'critical');
  assert.equal(c.rule, 'no-barrier-no-warning');
});

test('connected equipment is one level lower, two steps away is not linked', () => {
  const [c] = findCombinations([item('1', 'bypass', 'V-101'), item('2', 'alarm', 'P-101')], plant, today);
  assert.equal(c.level, 'high');
  assert.equal(findCombinations([item('1', 'bypass', 'V-101'), item('2', 'alarm', 'E-101')], plant, today).length, 0);
});

test('overdue raises the level, and never above critical', () => {
  const mk = (exp) => findCombinations([item('1', 'containment', 'V-101', exp), item('2', 'alarm', 'V-101')], plant, today)[0].level;
  assert.equal(mk('2027-01-30'), 'high');
  assert.equal(mk('2026-12-01'), 'critical');
});

test('only confirmed, live changes count, and rules can be switched off', () => {
  const a = item('1', 'bypass', 'V-101');
  for (const s of ['candidate', 'removed', 'dismissed', 'permanent']) {
    assert.equal(findCombinations([a, item('2', 'alarm', 'V-101', null, s)], plant, today).length, 0, s);
  }
  assert.equal(findCombinations([a, item('2', 'alarm', 'V-101')], plant, today, ['no-barrier-no-warning']).length, 0);
});

test('preview shows what a candidate would cause without changing it', () => {
  const cand = item('2', 'alarm', 'V-101', null, 'candidate');
  assert.equal(previewCombinations(cand, [item('1', 'bypass', 'V-101'), cand], plant, today).length, 1);
  assert.equal(cand.status, 'candidate');
});

test('timing boundaries', () => {
  assert.equal(timing(item('1', 'alarm', 'V', today), today).state, 'due');
  assert.equal(timing(item('1', 'alarm', 'V', '2026-12-19'), today).state, 'overdue');
  assert.equal(timing(item('1', 'alarm', 'V', '2026-12-28'), today).state, 'ok');
});

test('map state takes the worst level', () => {
  const items = [item('1', 'bypass', 'V-101', '2026-12-01'), item('2', 'alarm', 'V-101'), item('3', 'alarm', 'P-101')];
  const s = equipmentState(items, findCombinations(items, plant, today), today);
  assert.deepEqual(s['V-101'], { live: 2, overdue: 1, level: 'critical' });
});

test('connected equipment never reaches critical, even when overdue', () => {
  const [c] = findCombinations([item('1', 'bypass', 'V-101', '2026-12-01'), item('2', 'alarm', 'P-101')], plant, today);
  assert.equal(c.level, 'high');
});

test('every phrase the detector accepts can be found by the Jira search', () => {
  const phrases = [
    'bypass', 'by-pass', 'bypassed', 'by-passed', 'bypassing', 'by-passing', 'jumper', 'jumpered',
    'interlock defeated', 'interlock disabled', 'interlock jumpered', 'interlock removed', 'trip defeated', 'trip disabled', 'trip jumpered',
    'relief valve isolated', 'relief valve blocked', 'safety valve gagged',
    ...['silenced', 'disabled', 'inhibited', 'suppressed', 'shelved', 'muted'].flatMap((w) => [`alarm ${w}`, `${w} the high level alarm`]), 'alarm turned off',
    ...['hose', 'pipe', 'piping', 'pipework', 'spool', 'line', 'clamp', 'patch', 'weld', 'support', 'seal', 'repair'].map((w) => `temporary ${w}`),
    'leak clamp', 'leak repair clamp', 'clamped the leak', 'flexible hose', 'hose fitted', 'hose installed', 'hose connected', 'hose rigged', 'composite wrap', 'epoxy patch',
    'forced output', 'forced open', 'signal was forced', 'manual override', 'overridden', 'in manual mode', 'in manual control', 'running in manual', 'left in manual', 'hand control',
    'substitute gasket', 'non-standard seal', 'nonstandard seal', 'non-oem part', 'nonoem part', 'non-spec bearing', 'nonspec bearing',
    ...['loan', 'borrowed', 'rental', 'hire'].flatMap((w) => ['pump', 'motor', 'unit', 'compressor'].map((x) => `${w} ${x}`)),
  ];
  for (const phrase of phrases) {
    assert.ok(d(`${phrase} on P-101`), `the detector should accept "${phrase}"`);
    assert.ok(SCAN_TERMS.some((t) => ` ${phrase} `.includes(` ${t.replace(/"/g, '')} `)), `the search would miss "${phrase}"`);
  }
});
