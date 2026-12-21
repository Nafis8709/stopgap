import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';

export async function call(name, payload = {}) {
  const r = await invoke(name, payload);
  if (!r?.ok) throw new Error(r?.error || 'Something went wrong. Try again.');
  return r.data;
}

/** Loads the app state, and reloads it after each change, so the screen never guesses. */
export function useStopgap() {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fresh = useRef([]);

  const reload = useCallback(async (ids = []) => {
    fresh.current = [...new Set([...ids, ...fresh.current])].slice(0, 60);
    const next = await call('getState', { fresh: fresh.current });
    setState(next);
    return next;
  }, []);

  useEffect(() => { reload().catch((e) => setError(e.message)); }, [reload]);

  /** Runs one action. Returns true when it worked; errors go to the caller's form. */
  const act = useCallback(async (name, payload, done) => {
    setNotice('');
    const r = await call(name, payload);
    await reload(r?.ids || []);
    setNotice(r?.warning || done || '');
    return r;
  }, [reload]);

  return { state, error, notice, setNotice, act, reload };
}
