import { createService } from '../../../src/service.js';
import { fakeBackend } from './fake.js';

const f = fakeBackend();
const service = createService(f);
const q = new URLSearchParams(location.search);
const ready = q.has('empty') ? Promise.resolve() : service.loadSample({ projectKey: 'PLANT' }).then(() => service.finishSample());
if (q.has('dark')) document.documentElement.dataset.colorMode = 'dark';

export async function invoke(name, payload) {
  await ready;
  await new Promise((r) => { setTimeout(r, 80); });
  try { return { ok: true, data: (await service[name](payload || {})) ?? null }; } catch (e) { return { ok: false, error: e.message }; }
}
export const view = {
  theme: { enable: async () => {} },
  getContext: async () => { await ready; return q.has('issue') ? { extension: { type: 'jira:issueContext', issue: { id: q.get('issue') } } } : { extension: { type: 'jira:globalPage' } }; },
};
export const router = { open: (u) => console.log('open', u) };
