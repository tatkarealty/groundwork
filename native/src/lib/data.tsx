// The app's copy of Groundwork data, kept in step with the server the same way the website does
// (src/sync.js): load everything, apply changes with the shared reducer, send small diffs back,
// and pick up other people's changes every 30 seconds and whenever the app comes back to the front.
import React, { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { reducer } from '@shared/store.js';
import { emptyState, makeSeed } from '@shared/seed.js';
import { fromRecords, diff } from '@shared/records.js';
import { demoState } from './demo';
import { api, me, signIn as apiSignIn, signOut as apiSignOut, commStatus, ApiError, type Account, type CommStatus } from './api';

const POLL_MS = 30000;
type Mode = 'checking' | 'signed-out' | 'loading' | 'ready' | 'error' | 'demo';
type Ctx = {
  s: any; dispatch: (a: any) => void; account: Account | null; mode: Mode; error: string; saving: 'saved' | 'saving' | 'error';
  comm: CommStatus; external: string[]; signIn: (email: string, pw: string) => Promise<void>; signOut: () => Promise<void>; refresh: () => Promise<void>; refreshComm: () => Promise<void>; demo: () => void;
  toast: (msg: string) => void; toastMsg: string | null;
};
const DataCtx = createContext<Ctx | null>(null);
export const useData = () => useContext(DataCtx)!;

function rootReducer(s: any, a: any) { return a.type === 'replace' ? a.state : reducer(s, a); }

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [s, dispatch] = useReducer(rootReducer, null, emptyState);
  const [account, setAccount] = useState<Account | null>(null);
  const [mode, setMode] = useState<Mode>('checking');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<'saved' | 'saving' | 'error'>('saved');
  const [comm, setComm] = useState<CommStatus>(null);
  const [external, setExternal] = useState<string[]>([]);
  const [toastMsg, setToast] = useState<string | null>(null);
  const base = useRef<any>(null);
  const queue = useRef({ up: new Map<string, any>(), del: new Map<string, any>() });
  const sending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sRef = useRef(s); sRef.current = s;
  const acctRef = useRef(account); acctRef.current = account;
  const pending = () => queue.current.up.size + queue.current.del.size;

  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToast(null), 2400); return () => clearTimeout(t); }, [toastMsg]);

  const lostSession = useCallback(() => { setAccount(null); setMode('signed-out'); base.current = null; dispatch({ type: 'replace', state: emptyState() }); }, []);

  const load = useCallback(async (initial: boolean) => {
    if (!initial && (pending() || sending.current)) return;
    try {
      const d = await api<{ records: any[]; external?: string[] }>('/api/data');
      setExternal((x) => (JSON.stringify(x) === JSON.stringify(d.external || []) ? x : d.external || []));
      if (!initial && (pending() || sending.current)) return;
      let next = reducer(initial ? emptyState() : sRef.current, { type: 'remote/load', data: fromRecords(d.records || []) });
      base.current = next;
      if (acctRef.current) next = reducer(next, { type: 'me/sync', account: acctRef.current });
      dispatch({ type: 'replace', state: next });
      setMode('ready'); setError('');
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 401) { lostSession(); return; }
      if (initial) { setMode('error'); setError(e.message || 'Couldn’t load your data.'); }
    }
  }, [lostSession]);

  const start = useCallback(async (acct: Account) => {
    setAccount(acct); acctRef.current = acct; setMode('loading');
    commStatus().then(setComm);
    await load(true);
  }, [load]);

  // On launch: is there still a session from last time?
  useEffect(() => {
    me().then((a) => (a ? start(a) : setMode('signed-out'))).catch(() => { setMode('error'); setError('Can’t reach Groundwork. Check your connection.'); });
  }, []);

  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (sending.current || !pending()) return;
    sending.current = true; setSaving('saving');
    const up = [...queue.current.up.values()], del = [...queue.current.del.values()];
    queue.current = { up: new Map(), del: new Map() };
    try {
      await api('/api/data', { upserts: up, deletes: del });
      setSaving(pending() ? 'saving' : 'saved');
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 401) { lostSession(); return; }
      for (const x of up) { const k = x.kind + ':' + x.id; if (!queue.current.up.has(k) && !queue.current.del.has(k)) queue.current.up.set(k, x); }
      for (const x of del) { const k = x.kind + ':' + x.id; if (!queue.current.up.has(k) && !queue.current.del.has(k)) queue.current.del.set(k, x); }
      setSaving('error');
      timer.current = setTimeout(flush, 5000);
    } finally {
      sending.current = false;
      if (pending() && !timer.current) timer.current = setTimeout(flush, 600);
    }
  }, [lostSession]);

  // Queue every local change for the server.
  useEffect(() => {
    if (mode !== 'ready' || !base.current) return;
    const prev = base.current; base.current = s;
    if (prev === s) return;
    const { upserts, deletes } = diff(prev, s);
    if (!upserts.length && !deletes.length) return;
    for (const x of upserts) { const k = x.kind + ':' + x.id; queue.current.del.delete(k); queue.current.up.set(k, x); }
    for (const x of deletes) { const k = x.kind + ':' + x.id; queue.current.up.delete(k); queue.current.del.set(k, x); }
    setSaving('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  }, [s, mode]);

  // Other people's changes.
  useEffect(() => {
    if (mode !== 'ready') return;
    const iv = setInterval(() => load(false), POLL_MS);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') load(false); else if (pending()) flush(); });
    return () => { clearInterval(iv); sub.remove(); };
  }, [mode, load, flush]);

  const value: Ctx = {
    s, dispatch, account, mode, error, saving, comm, external, toastMsg, toast: setToast,
    signIn: async (email, pw) => { const a = await apiSignIn(email, pw); await start(a); },
    signOut: async () => { if (mode === 'demo') { lostSession(); return; } await flush(); await apiSignOut(); lostSession(); },
    refresh: () => load(false),
    refreshComm: async () => { setComm(await commStatus()); },
    // Sample data, nothing saved: for trying the app without an account (development builds only).
    demo: () => { base.current = null; const seed = demoState(); dispatch({ type: 'replace', state: seed }); const u = seed.users.find((x: any) => x.id === seed.me); setAccount({ email: u?.email || 'demo@groundhq.app', name: u?.name || 'Demo', role: 'owner' }); setMode('demo'); },
  };
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
