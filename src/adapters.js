import api, { route, privacy as forgePrivacy } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { adfToText } from './engine/detect.js';

export const store = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value),
  delete: (key) => kvs.delete(key),
  async list(prefix) {
    const out = [];
    let cursor;
    do {
      let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) q = q.cursor(cursor);
      const page = await q.getMany();
      out.push(...page.results.map((r) => r.value));
      cursor = page.nextCursor;
    } while (cursor);
    return out;
  },
};

const FIELDS = ['summary', 'description', 'status', 'created', 'assignee', 'reporter', 'project', 'labels', 'comment'];
const person = (u) => (u ? { accountId: u.accountId, displayName: u.displayName } : null);

const normalise = (i) => ({
  id: String(i.id),
  key: i.key,
  projectKey: i.fields.project?.key || i.key.split('-')[0],
  summary: i.fields.summary || '',
  description: adfToText(i.fields.description),
  comments: (i.fields.comment?.comments || []).map((c) => ({ body: adfToText(c.body), created: c.created })),
  done: i.fields.status?.statusCategory?.key === 'done',
  created: i.fields.created,
  assignee: person(i.fields.assignee),
  reporter: person(i.fields.reporter),
  labels: i.fields.labels || [],
});

const doc = (content) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content }] });

async function call(requester, path, method = 'GET', body) {
  const res = await requester(path, {
    method,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* an HTML error page */ }
  if (!res.ok) {
    const detail = [...(data?.errorMessages || []), ...Object.values(data?.errors || {}).filter((e) => typeof e === 'string')].join(' ');
    throw Object.assign(new Error(detail || `Request failed (${res.status}).`), { status: res.status });
  }
  return data;
}

export function makeJira(as) {
  const client = as === 'app' ? api.asApp() : api.asUser();
  const jira = (path, method, body) => call((p, o) => client.requestJira(p, o), path, method, body);

  async function fetchIssues(ids) {
    const chunks = [];
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
    const pages = await Promise.all(chunks.map((c) => jira(route`/rest/api/3/issue/bulkfetch`, 'POST', { issueIdsOrKeys: c, fields: FIELDS })));
    return new Map(pages.flatMap((p) => p.issues || []).map((i) => [String(i.id), normalise(i)]));
  }

  return {
    fetch: fetchIssues,
    async search(jql, token, maxResults = 50) {
      const page = await jira(route`/rest/api/3/search/jql`, 'POST', { jql, maxResults, fields: FIELDS, ...(token ? { nextPageToken: token } : {}) });
      return { issues: (page.issues || []).map(normalise), next: page.nextPageToken || null };
    },
    async canEdit(issueId) {
      try { return (await jira(route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=EDIT_ISSUES`)).permissions.EDIT_ISSUES.havePermission; } catch { return false; }
    },
    async isAdmin() {
      return (await jira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`)).permissions.ADMINISTER.havePermission;
    },
    comment(issueId, text, mention) {
      const content = [...(mention?.accountId ? [{ type: 'mention', attrs: { id: mention.accountId } }, { type: 'text', text: ' ' }] : []), { type: 'text', text }];
      return jira(route`/rest/api/3/issue/${issueId}/comment`, 'POST', { body: doc(content) });
    },
    async projects() {
      const page = await jira(route`/rest/api/3/project/search?action=create&maxResults=50&orderBy=name`);
      return page.values.map((p) => ({ key: p.key, name: p.name }));
    },
    async users(query, issueId) {
      const list = issueId
        ? await jira(route`/rest/api/3/user/assignable/search?issueId=${issueId}&query=${query}&maxResults=10`)
        : await jira(route`/rest/api/3/user/search?query=${query}&maxResults=10`);
      return list.map(person);
    },
    async create(projectKey, tickets) {
      const types = (await jira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`)).issueTypes || [];
      const usable = types.filter((t) => !t.subtask && (t.hierarchyLevel ?? 0) === 0);
      const type = usable.find((t) => /^task$/i.test(t.name)) || usable[0];
      if (!type) throw new Error('That project has no ticket type Stopgap can use.');
      const made = await jira(route`/rest/api/3/issue/bulk`, 'POST', {
        issueUpdates: tickets.map((t) => ({ fields: { project: { key: projectKey }, issuetype: { id: type.id }, summary: t.summary, description: doc([{ type: 'text', text: t.description }]), labels: [t.label] } })),
      });
      const ids = made.issues.map((i) => String(i.id));
      if (made.errors?.length) {
        await Promise.all(ids.map((id) => jira(route`/rest/api/3/issue/${id}`, 'DELETE').catch(() => {})));
        throw new Error('Jira rejected some sample tickets. Try a project with no required custom fields.');
      }
      return ids;
    },
    async close(issueId) {
      const { transitions } = await jira(route`/rest/api/3/issue/${issueId}/transitions`);
      const t = transitions.find((x) => x.to?.statusCategory?.key === 'done');
      if (t) await jira(route`/rest/api/3/issue/${issueId}/transitions`, 'POST', { transition: { id: t.id } });
    },
    /** Only ever deletes tickets that still carry the sample label. */
    async deleteSample(issueId, label) {
      const issue = (await fetchIssues([issueId])).get(issueId);
      if (!issue) {
        // Already deleted by hand: nothing left to do. Any other failure is reported.
        try { await jira(route`/rest/api/3/issue/${issueId}?fields=labels`); } catch (e) { if (e.status === 404) return; throw e; }
        throw new Error('Could not read this ticket.');
      }
      if (!issue.labels.includes(label)) throw new Error('This ticket no longer has the sample label.');
      await jira(route`/rest/api/3/issue/${issueId}`, 'DELETE');
    },
  };
}

export function makeConfluence() {
  const wiki = (path, method, body) => call((p, o) => api.asUser().requestConfluence(p, o), path, method, body);
  return {
    async spaces() {
      const page = await wiki(route`/wiki/api/v2/spaces?limit=100&status=current`);
      return page.results.map((s) => ({ id: s.id, name: s.name }));
    },
    async createPage(spaceId, title, value) {
      const page = await wiki(route`/wiki/api/v2/pages`, 'POST', { spaceId, status: 'current', title, body: { representation: 'storage', value } });
      return `/wiki${page._links.webui}`;
    },
  };
}

export const privacy = {
  report: (accounts) => forgePrivacy.reportPersonalData(accounts),
  async nameOf(accountId) {
    return (await call((p, o) => api.asApp().requestJira(p, o), route`/rest/api/3/user?accountId=${accountId}`)).displayName;
  },
};

export async function whoAmI(accountId) {
  try { return person(await call((p, o) => api.asUser().requestJira(p, o), route`/rest/api/3/myself`)); } catch { return { accountId, displayName: 'Unknown user' }; }
}
