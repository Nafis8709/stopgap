// In-memory Jira and storage for the local preview and the tests. Never shipped.
export function fakeBackend({ admin = true } = {}) {
  const data = new Map();
  const issues = new Map();
  const state = { admin, hidden: new Set(), comments: [], noEdit: new Set() };
  const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const me = { accountId: 'u1', displayName: 'Alex Morgan' };
  let n = 100;
  return {
    state, issues, me, data,
    store: {
      get: async (k) => copy(data.get(k)),
      set: async (k, v) => { data.set(k, copy(v)); },
      delete: async (k) => { data.delete(k); },
      list: async (p) => [...data].filter(([k]) => k.startsWith(p)).map(([, v]) => copy(v)),
    },
    jira: {
      fetch: async (ids) => new Map(ids.filter((id) => issues.has(id) && !state.hidden.has(id)).map((id) => [id, copy(issues.get(id))])),
      search: async (jql) => {
        if (jql.includes('BAD')) throw new Error('bad jql');
        // Applies the real search words, so a ticket the query would miss is missed here too.
        const words = [...jql.matchAll(/text ~ "((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\"/g, '').toLowerCase());
        const said = (i) => ` ${[i.summary, i.description, ...i.comments.map((c) => c.body)].join(' ').toLowerCase().replace(/[^a-z0-9-]+/g, ' ')} `;
        return { issues: [...issues.values()].filter((i) => !state.hidden.has(i.id) && words.some((w) => said(i).includes(` ${w} `))).map(copy), next: null };
      },
      canEdit: async (id) => !state.noEdit.has(id),
      isAdmin: async () => state.admin,
      comment: async (id, text) => { state.comments.push({ id, text }); },
      projects: async () => [{ key: 'PLANT', name: 'Plant maintenance' }],
      users: async (q) => [me, { accountId: 'u2', displayName: 'Priya Nair' }, { accountId: 'u3', displayName: 'Tom Okafor' }]
        .filter((u) => u.displayName.toLowerCase().includes((q || '').toLowerCase())),
      create: async (projectKey, list) => list.map((t) => {
        n += 1;
        const id = String(10000 + n);
        issues.set(id, { id, key: `${projectKey}-${n}`, projectKey, summary: t.summary, description: t.description, comments: [], done: false, created: new Date().toISOString(), assignee: null, reporter: me, labels: [t.label] });
        return id;
      }),
      close: async (id) => { issues.get(id).done = true; },
      deleteSample: async (id) => { issues.delete(id); },
    },
    confluence: { spaces: async () => [{ id: '1', name: 'Operations' }], createPage: async () => '/wiki/spaces/OPS/pages/1' },
  };
}
