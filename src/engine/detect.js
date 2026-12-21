// Finds wording in work orders that suggests a temporary fix was installed.
// Pure functions: no Jira, no storage, no clock.

export const TYPES = {
  bypass: 'Bypass',
  alarm: 'Silenced alarm',
  containment: 'Temporary piping or repair',
  control: 'Manual override',
  substitute: 'Substitute part',
};

// `type` signals say what was changed. `temp` signals say it was not meant to last.
const TYPE_SIGNALS = [
  ['bypass', /\b(?:by-?pass(?:ed|ing)?|interlock (?:defeated|disabled|jumpered|removed)|trip (?:defeated|disabled|jumpered)|(?:relief|safety) valve (?:isolated|blocked|gagged)|jumper(?:ed)?)\b/gi],
  ['alarm', /\b(?:alarms? (?:is |was |has been )?(?:silenced|disabled|inhibited|suppressed|shelved|muted|turned off)|(?:silenced|disabled|inhibited|suppressed|shelved|muted) (?:the |an? )?(?:[\w-]+ ){0,3}alarms?)\b/gi],
  ['containment', /\b(?:temporary (?:hose|pipe|piping|pipework|spool|line|clamp|patch|weld|support|seal|repair)|leak (?:repair )?clamp|clamped (?:the |a )?leak|flexible hose|hose (?:fitted|installed|connected|rigged)|composite wrap|epoxy patch)\b/gi],
  ['control', /\b(?:forced (?:signal|output|input|value|open|closed|on|off)|signal (?:is |was )?forced|manual override|overridden|in manual (?:mode|control)|(?:running|left|placed|put) in manual|hand control)\b/gi],
  ['substitute', /\b(?:substitute (?:part|gasket|seal|bearing|motor|pump|valve)|non-?(?:standard|oem|spec) (?:part|gasket|seal|bearing|motor|valve)|(?:loan|borrowed|rental|hire) (?:pump|motor|unit|compressor))\b/gi],
];

const TEMP_SIGNALS = [
  ['strong', /\b(?:temporar(?:y|ily)|interim|stop-?gap|for now|short[- ]term (?:fix|repair|measure)|until (?:the |a |an |we |new |next )?(?:[\w-]+ ){0,4}(?:arrives?|delivered|replaced|repaired|available|shutdown|turnaround|outage|fixed)|pending (?:the |a )?(?:part|parts|delivery|replacement|repair|spare)s?|next (?:shutdown|turnaround|outage))\b/gi],
];

const REMOVED = /\b(?:(?:temporary |the )?(?:by-?pass|hose|clamp|jumper|override|patch|spool|loan pump|fix) (?:has been |have been |was |is |now )*(?:removed|taken out|reversed|cleared)|removed (?:the )?(?:temporary |flexible )?(?:by-?pass|hose|clamp|jumper|override|patch|spool)|(?:returned|restored) to (?:normal|service|design|auto(?:matic)?)|alarm (?:has been |was |is )?(?:re-?enabled|restored|reinstated)|permanent (?:repair|fix|replacement) (?:completed|installed|done))\b/gi;

// Requests and refusals: the words appear, but nothing was installed.
const NEGATED = /\b(?:do not|don't|never|no|without|not|avoid|must not|cannot)\s+(?:be\s+|use\s+|install\s+|fit\s+|a\s+|any\s+|the\s+)*$/i;

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  const inner = adfToText(node.content);
  return /^(paragraph|heading|listItem|tableRow|blockquote|codeBlock)$/.test(node.type) ? `${inner}\n` : inner;
}

// Plant tags look like V-101, P-204A, PSV-301. Jira keys look the same, so the
// prefix must be a known equipment or instrument code.
const EQUIPMENT = {
  V: 'vessel', D: 'vessel', R: 'vessel', TK: 'tank', T: 'column', C: 'column',
  P: 'pump', K: 'pump', E: 'exchanger', HX: 'exchanger', H: 'heater', F: 'heater', B: 'heater',
};
const INSTRUMENT = /^(?:PSV|PRV|LAH|LAHH|LAL|LALL|PAH|PAHH|PAL|TAH|TAHH|TAL|LT|PT|TT|FT|LIC|PIC|TIC|FIC|LCV|PCV|TCV|FCV|XV|SDV|LSHH|LSH|PSHH|TSHH|GD)$/;

export const kindOf = (tag) => EQUIPMENT[tag.split('-')[0]] || 'unit';

export function findTags(text, projectKeys = []) {
  const equipment = [];
  const instruments = [];
  const skip = new Set(projectKeys);
  for (const m of text.matchAll(/\b([A-Z]{1,4})-(\d{2,4}[A-Z]?)\b/g)) {
    const tag = m[0];
    if (skip.has(m[1])) continue;
    if (EQUIPMENT[m[1]] && !equipment.includes(tag)) equipment.push(tag);
    else if (INSTRUMENT.test(m[1]) && !instruments.includes(tag)) instruments.push(tag);
  }
  return { equipment, instruments };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const iso = (y, m, d) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
};

// Only unambiguous formats: 2026-10-02, 2 Oct 2026, Oct 2, 2026. 02/10/2026 is
// ignored because it means different days in different countries.
export function findDate(text, before = /\b(?:installed|fitted|since|on|from|started|dated)\b[^.\n]{0,24}$/i) {
  const re = /\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{4})\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2}),? (\d{4})\b/gi;
  for (const m of text.matchAll(re)) {
    if (!before.test(text.slice(Math.max(0, m.index - 40), m.index))) continue;
    const month = (s) => MONTHS.indexOf(s.toLowerCase()) + 1;
    const found = m[1] ? iso(+m[1], +m[2], +m[3]) : m[4] ? iso(+m[6], month(m[5]), +m[4]) : iso(+m[9], month(m[7]), +m[8]);
    if (found) return found;
  }
  return null;
}

function hits(text, re) {
  return [...text.matchAll(re)]
    .filter((m) => !NEGATED.test(text.slice(Math.max(0, m.index - 30), m.index)))
    .map((m) => ({ phrase: m[0], index: m.index }));
}

function snippet(text, index, length) {
  const start = Math.max(0, text.lastIndexOf('\n', index) + 1, index - 110);
  const lineEnd = text.indexOf('\n', index + length);
  const end = Math.min(lineEnd < 0 ? text.length : lineEnd, index + length + 130);
  return {
    before: (start > 0 && text[start - 1] !== '\n' ? '…' : '') + text.slice(start, index),
    match: text.slice(index, index + length),
    after: text.slice(index + length, end) + (end < text.length && text[end] !== '\n' ? '…' : ''),
  };
}

/**
 * @param issue {key, summary, description, comments: [{body, created}], done, created, projectKey}
 * @returns null, or what was found and why.
 */
export function detect(issue) {
  const parts = [
    { source: 'Summary', text: issue.summary || '' },
    { source: 'Description', text: issue.description || '' },
    ...(issue.comments || []).map((c) => ({ source: 'Comment', text: c.body || '' })),
  ];

  let best = null;
  const tempHits = [];
  let removedAt = -1;
  let lastHitAt = -1;
  parts.forEach((part, order) => {
    const removed = hits(part.text, REMOVED);
    if (removed.length) removedAt = order;
    for (const [, re] of TEMP_SIGNALS) hits(part.text, re).forEach((h) => tempHits.push({ ...h, order, part }));
    for (const [type, re] of TYPE_SIGNALS) {
      for (const h of hits(part.text, re)) {
        // "bypass removed" is evidence of removal, not of a live bypass.
        if (removed.some((r) => h.index >= r.index && h.index < r.index + r.phrase.length)) continue;
        lastHitAt = order;
        if (!best || (best.order === 0 && order > 0 && best.type === type)) best = { type, ...h, order, part };
      }
    }
  });

  if (!best && !tempHits.length) return null;
  const all = parts.map((p) => p.text).join('\n');
  const { equipment, instruments } = findTags(all, [issue.projectKey].filter(Boolean));
  const saysTemporary = tempHits.length > 0;
  // Temporary wording alone ("temporarily unavailable") is too weak without a tag and a known change type.
  if (!best) return null;
  if (!saysTemporary && !equipment.length) return null;

  const reasons = [`Mentions "${best.phrase.toLowerCase()}"`];
  let score = 40;
  if (saysTemporary) { score += 30; reasons.push(`Says "${tempHits[0].phrase.toLowerCase()}"`); }
  if (equipment.length) { score += 20; reasons.push(`Names equipment ${equipment[0]}`); }
  const likelyRemoved = removedAt >= 0 && removedAt >= lastHitAt;
  if (likelyRemoved) { score -= 50; reasons.push('A later note says it was removed'); }
  else if (issue.done) { score += 10; reasons.push('The ticket is closed, with no note that it was removed'); }
  score = Math.max(0, Math.min(100, score));

  return {
    type: best.type,
    equipment,
    instruments,
    score,
    confidence: score >= 80 ? 'high' : score >= 50 ? 'medium' : 'low',
    likelyRemoved,
    reasons,
    evidence: { source: best.part.source, ...snippet(best.part.text, best.index, best.phrase.length) },
    installedAt: findDate(all) || (issue.created || '').slice(0, 10) || null,
    installedFrom: findDate(all) ? 'text' : 'created',
  };
}

// Broad on purpose: Jira narrows the list, detect() makes the decision.
// Every phrase TYPE_SIGNALS accepts must contain one of these (there is a test for it),
// or a scan would never see the ticket. Common words are searched as phrases.
export const SCAN_TERMS = [
  'temporary', 'temporarily', 'interim', 'stopgap', '"for now"',
  'bypass', 'bypassed', 'bypassing', '"by-pass"', '"by-passed"', '"by-passing"', 'jumper', 'jumpered', 'defeated',
  '"interlock removed"', '"valve isolated"', '"valve blocked"', 'gagged',
  'silenced', 'disabled', 'inhibited', 'suppressed', 'shelved', 'muted', '"turned off"',
  'clamp', 'clamped', 'hose', '"composite wrap"', '"epoxy patch"',
  'forced', 'override', 'overridden', '"in manual"', '"hand control"',
  'substitute', '"non-standard"', 'nonstandard', '"non-oem"', 'nonoem', '"non-spec"', 'nonspec',
  'loan', 'borrowed', 'rental', '"hire pump"', '"hire motor"', '"hire unit"', '"hire compressor"',
];

export function buildJql(extra = '', years = 5) {
  const terms = SCAN_TERMS.map((t) => `text ~ "${t.replace(/"/g, '\\"')}"`).join(' OR ');
  const scope = extra.trim() ? `(${extra.trim()}) AND ` : '';
  return `${scope}created >= -${years * 365}d AND (${terms}) ORDER BY created DESC`;
}
