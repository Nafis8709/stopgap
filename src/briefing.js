import { TYPES } from './engine/detect.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const LEVEL_LABEL = { critical: 'Critical', high: 'High', watch: 'Watch' };

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function dueText(item) {
  if (item.days === null || item.days === undefined) return '';
  if (item.days === 0) return 'Ends today';
  return `${count(Math.abs(item.days), 'day')} ${item.days < 0 ? 'overdue' : 'left'}`;
}

/** Order people should read in: worst first. */
export function briefingData(state) {
  const visible = new Map(state.items.filter((i) => !i.hidden).map((i) => [i.id, i]));
  const active = state.items.filter((i) => i.status === 'active').sort((a, b) => (a.expiresAt || '').localeCompare(b.expiresAt || ''));
  return {
    combos: state.combos.map((c) => ({ ...c, items: c.itemIds.map((id) => visible.get(id) || null) })),
    overdue: active.filter((i) => i.state === 'overdue'),
    due: active.filter((i) => i.state === 'due'),
    ok: active.filter((i) => i.state === 'ok'),
    waiting: state.items.filter((i) => i.status === 'candidate').length,
    total: active.length,
  };
}

export const briefingLead = (b) => [
  `${count(b.total, 'temporary change')} in place.`,
  `${b.overdue.length} past the end date.`,
  `${count(b.waiting, 'possible change')} waiting for review.`,
].join(' ');

export const DISCLAIMER = 'This briefing flags items for people to check. It does not show that the plant is safe.';

export function briefingHtml(state) {
  const b = briefingData(state);
  const row = (i) => `<tr><td>${esc(i.equipment)}</td><td>${esc(TYPES[i.type])}</td><td>${i.hidden ? 'Restricted ticket' : `${esc(i.key)}: ${esc(i.summary)}`}</td><td>${esc(i.owner?.displayName)}</td><td>${esc(dueText(i))}</td></tr>`;
  const table = (title, list) => (list.length
    ? `<h2>${title}</h2><table><tbody><tr><th>Equipment</th><th>Change</th><th>Ticket</th><th>Owner</th><th>End date</th></tr>${list.map(row).join('')}</tbody></table>` : '');
  const combos = b.combos.length
    ? `<ul>${b.combos.map((c) => `<li><p><strong>${LEVEL_LABEL[c.level]}: ${esc(c.title)}</strong> (${esc(c.where.join(', '))})</p><p>${esc(c.why)}</p><p>Tickets: ${c.items.map((i) => (i ? esc(i.key) : 'restricted ticket')).join(', ')}</p></li>`).join('')}</ul>`
    : '<p>None found by the current rules.</p>';
  return `<p>${esc(state.today)}. ${briefingLead(b)}</p><h2>Combinations to check</h2>${combos}${table('Past the end date', b.overdue)}${table('Ending within 7 days', b.due)}${table('Other temporary changes', b.ok)}<p><em>${DISCLAIMER}</em></p>`;
}
