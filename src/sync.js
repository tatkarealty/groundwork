// Keeps the app in step with the shared database on the live site.
// Every change is diffed against the last state the server confirmed and sent
// as small upserts/deletes; other people's changes come in by polling.
import { reducer } from './store.js';
import { emptyState } from './seed.js';
import { toRecords, fromRecords, diff } from './records.js';
export { toRecords, fromRecords, diff };

const { useState, useEffect, useRef, useCallback } = React;
const POLL_MS = 30000;

async function getAll() {
  const r = await fetch('/api/data', { credentials: 'same-origin' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Could not load data.'), { code: d.code, status: r.status });
  return d;
}
async function post(body) {
  const r = await fetch('/api/data', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Could not save.'), { status: r.status });
  return d;
}

// mode: 'checking' | 'local' | 'loading' | 'empty' | 'synced' | 'error'
export function useSync(s, dispatch, auth) {
  const [mode, setMode] = useState('checking');
  const [status, setStatus] = useState('saved');
  const [error, setError] = useState('');
  const [meta, setMeta] = useState({ external: [] });
  const base = useRef(null);
  const queue = useRef({ up: new Map(), del: new Map() });
  const sending = useRef(false);
  const timer = useRef(null);
  const sRef = useRef(s); sRef.current = s;
  const account = auth.account;

  const pendingCount = () => queue.current.up.size + queue.current.del.size;

  const applyRemote = useCallback((rows) => {
    const loaded = reducer(sRef.current, { type: 'remote/load', data: fromRecords(rows) });
    base.current = loaded;
    dispatch({ type: 'replace', state: account ? reducer(loaded, { type: 'me/sync', account }) : loaded });
  }, [account, dispatch]);

  const load = useCallback(async (initial) => {
    if (!initial && (pendingCount() || sending.current)) return;
    try {
      const d = await getAll(); const rows = d.records;
      setMeta((m) => (JSON.stringify(m.external) === JSON.stringify(d.external || []) ? m : { external: d.external || [] }));
      if (!initial && (pendingCount() || sending.current)) return;
      if (!rows.length) { if (initial) setMode('empty'); return; }
      applyRemote(rows);
      setMode('synced'); setError('');
    } catch (e) {
      if (e.status === 401) { location.reload(); return; }
      if (initial) { setMode('error'); setError(e.message); }
    }
  }, [applyRemote]);

  // Decide the mode once we know whether someone is signed in.
  useEffect(() => {
    if (!auth.checked) return;
    if (!account) { setMode('local'); return; }
    setMode('loading');
    load(true);
  }, [auth.checked, account?.email]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (sending.current || !pendingCount()) return;
    sending.current = true; setStatus('saving');
    const up = [...queue.current.up.values()], del = [...queue.current.del.values()];
    queue.current = { up: new Map(), del: new Map() };
    try {
      await post({ upserts: up, deletes: del });
      setStatus(pendingCount() ? 'saving' : 'saved');
    } catch (e) {
      if (e.status === 401) { location.reload(); return; }
      // Put the failed batch back unless something newer replaced it.
      for (const x of up) { const k = x.kind + ':' + x.id; if (!queue.current.up.has(k) && !queue.current.del.has(k)) queue.current.up.set(k, x); }
      for (const x of del) { const k = x.kind + ':' + x.id; if (!queue.current.up.has(k) && !queue.current.del.has(k)) queue.current.del.set(k, x); }
      setStatus('error');
      timer.current = setTimeout(flush, 5000);
    } finally {
      sending.current = false;
      if (pendingCount() && !timer.current) timer.current = setTimeout(flush, 600);
    }
  }, []);

  // Queue every local change.
  useEffect(() => {
    if (mode !== 'synced' || !base.current) return;
    const prev = base.current; base.current = s;
    if (prev === s) return;
    const { upserts, deletes } = diff(prev, s);
    if (!upserts.length && !deletes.length) return;
    for (const x of upserts) { const k = x.kind + ':' + x.id; queue.current.del.delete(k); queue.current.up.set(k, x); }
    for (const x of deletes) { const k = x.kind + ':' + x.id; queue.current.up.delete(k); queue.current.del.set(k, x); }
    setStatus('saving');
    clearTimeout(timer.current); timer.current = setTimeout(flush, 600);
  }, [s, mode]);

  // Pick up other people's changes.
  useEffect(() => {
    if (mode !== 'synced') return;
    const iv = setInterval(() => load(false), POLL_MS);
    const vis = () => { if (document.visibilityState === 'visible') load(false); };
    document.addEventListener('visibilitychange', vis);
    const leave = (e) => { if (pendingCount() || sending.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', leave);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('beforeunload', leave); };
  }, [mode, load]);

  // First-time setup: fill the empty database.
  const seedDb = useCallback(async (useCurrent) => {
    setMode('loading');
    try {
      const start = useCurrent ? { ...sRef.current, sample: false } : emptyState();
      await post({ upserts: toRecords(start), deletes: [] });
      await load(true);
    } catch (e) { setMode('error'); setError(e.message); }
  }, [load]);

  return { mode, status, error, meta, retry: () => { setMode('loading'); load(true); }, seedDb, refresh: () => load(false) };
}
