import ResolverModule from '@forge/resolver';
import { createService, UserError } from './service.js';
import { store, makeJira, makeConfluence, privacy, whoAmI } from './adapters.js';

// The bundler may hand back the CommonJS wrapper instead of the class.
const Resolver = ResolverModule.default || ResolverModule;

const forUser = async (accountId) => createService({ store, jira: makeJira('user'), confluence: makeConfluence(), me: await whoAmI(accountId) });

const CALLS = ['getState', 'scanPage', 'addIssue', 'confirm', 'dismiss', 'restore', 'remove', 'request', 'decide', 'savePlant', 'saveSettings', 'loadSample', 'finishSample', 'clearSample', 'publishBriefing', 'projects', 'users', 'spaces'];

const definitions = new Resolver();
CALLS.forEach((name) => definitions.define(name, async ({ payload, context }) => {
  const started = Date.now();
  try {
    const service = await forUser(context.accountId);
    const data = (await service[name](payload)) ?? null;
    const ms = Date.now() - started;
    if (ms > 3000) console.warn(`${name} took ${ms} ms`);
    return { ok: true, data };
  } catch (e) {
    if (!(e instanceof UserError)) console.error(`${name} failed: ${e.message}`);
    return { ok: false, error: e.message || 'Something went wrong.' };
  }
}));

export const resolver = definitions.getDefinitions();

export async function daily() {
  const done = await createService({ store, jira: makeJira('app'), confluence: null, privacy, me: { accountId: null, displayName: 'Stopgap' } }).daily();
  console.info(`daily check: ${done.tickets} tickets read, ${done.people} accounts checked, ${done.notified} owners told`);
}

export async function listTemporaryChanges(payload) {
  try {
    const service = await forUser(payload.context?.accountId);
    return await service.agentSummary({ equipment: payload.equipment });
  } catch (e) {
    console.error(`agent action failed: ${e.message}`);
    return { error: 'Stopgap could not read the register.' };
  }
}
