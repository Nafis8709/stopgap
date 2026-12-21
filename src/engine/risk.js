// Decides when several temporary changes are worse together than apart.
// Deliberately rule-based: every warning can be traced to a rule a person can read.

const DAY = 86400000;
export const addDays = (isoDate, n) => new Date(Date.parse(`${isoDate}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export const LEVELS = ['watch', 'high', 'critical'];

export const RULES = [
  { id: 'no-barrier-no-warning', pair: ['bypass', 'alarm'], level: 2, title: 'No protection and no warning',
    why: 'The bypass removes the protection, and the silenced alarm removes the warning that it is needed.' },
  { id: 'weak-and-unprotected', pair: ['containment', 'bypass'], level: 2, title: 'Weakened pipework with no protection',
    why: 'The temporary repair is the part most likely to fail, and the device meant to limit a failure is bypassed.' },
  { id: 'weak-and-unseen', pair: ['containment', 'alarm'], level: 1, title: 'A leak could go unnoticed',
    why: 'The temporary repair is more likely to leak, and the alarm that would show it is silenced.' },
  { id: 'manual-and-unprotected', pair: ['control', 'bypass'], level: 1, title: 'Manual control with no backstop',
    why: 'A person is controlling this by hand, and the device that catches a mistake is bypassed.' },
  { id: 'manual-and-unseen', pair: ['control', 'alarm'], level: 1, title: 'Manual control with no warning',
    why: 'A person is controlling this by hand without the alarm that tells them it is drifting.' },
  { id: 'weak-and-substitute', pair: ['containment', 'substitute'], level: 0, title: 'Two non-standard parts together',
    why: 'Neither part is the one the equipment was designed with, so their combined limits are unknown.' },
  { id: 'same-type', pair: null, level: 0, title: 'The same shortcut, twice',
    why: 'Two temporary changes of the same type are in place here. Check that the second was approved knowing about the first.' },
];

export const isLive = (i) => i.status === 'active';

export function timing(item, today) {
  if (!isLive(item) || !item.expiresAt) return { state: item.status, days: null };
  const days = daysBetween(today, item.expiresAt);
  return { state: days < 0 ? 'overdue' : days <= 7 ? 'due' : 'ok', days };
}

const ruleFor = (a, b) => RULES.find((r) => (r.pair ? (r.pair[0] === a && r.pair[1] === b) || (r.pair[0] === b && r.pair[1] === a) : a === b));

/** Every pair of live changes that a rule covers, on the same or directly connected equipment. */
export function findCombinations(items, plant, today, disabledRules = []) {
  const neighbours = new Map();
  const add = (a, b) => neighbours.set(a, (neighbours.get(a) || new Set()).add(b));
  (plant?.links || []).forEach(([a, b]) => { add(a, b); add(b, a); });

  const live = items.filter((i) => isLive(i) && i.equipment);
  const out = [];
  for (let x = 0; x < live.length; x += 1) {
    for (let y = x + 1; y < live.length; y += 1) {
      const a = live[x];
      const b = live[y];
      const same = a.equipment === b.equipment;
      if (!same && !neighbours.get(a.equipment)?.has(b.equipment)) continue;
      const rule = ruleFor(a.type, b.type);
      if (!rule || disabledRules.includes(rule.id)) continue;
      // Two similar shortcuts on different equipment is normal plant life, not a signal.
      if (!same && rule.level === 0) continue;
      const overdue = [a, b].some((i) => timing(i, today).state === 'overdue');
      // Critical is kept for one piece of equipment: across a pipe the link is likely, not certain.
      const level = Math.max(0, Math.min(same ? 2 : 1, rule.level - (same ? 0 : 1) + (overdue ? 1 : 0)));
      out.push({
        id: `${rule.id}:${[a.id, b.id].sort().join('+')}`,
        rule: rule.id,
        title: rule.title,
        why: rule.why,
        where: same ? [a.equipment] : [a.equipment, b.equipment],
        level: LEVELS[level],
        itemIds: [a.id, b.id],
        factors: [
          same ? `Both are on ${a.equipment}` : `${a.equipment} is connected to ${b.equipment}`,
          ...(overdue ? ['At least one is past its end date'] : []),
        ],
      });
    }
  }
  return out.sort((p, q) => LEVELS.indexOf(q.level) - LEVELS.indexOf(p.level) || p.id.localeCompare(q.id));
}

/** What confirming this candidate would add. Shown before the person decides. */
export function previewCombinations(candidate, items, plant, today, disabledRules) {
  const trial = { ...candidate, status: 'active' };
  return findCombinations([...items.filter((i) => i.id !== candidate.id), trial], plant, today, disabledRules)
    .filter((c) => c.itemIds.includes(candidate.id));
}

/** Worst state per equipment tag, for the map. */
export function equipmentState(items, combos, today) {
  const out = {};
  for (const i of items.filter((x) => isLive(x) && x.equipment)) {
    const s = (out[i.equipment] ||= { live: 0, overdue: 0, level: null });
    s.live += 1;
    if (timing(i, today).state === 'overdue') s.overdue += 1;
  }
  for (const c of combos) {
    for (const tag of c.where) {
      const s = out[tag];
      if (s && (s.level === null || LEVELS.indexOf(c.level) > LEVELS.indexOf(s.level))) s.level = c.level;
    }
  }
  return out;
}
