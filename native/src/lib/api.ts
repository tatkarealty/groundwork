// Talks to the live Groundwork server. Sign-in sets the same session cookie the website uses;
// iOS keeps it in the app's cookie store, so later requests are signed in.
export const BASE = 'https://groundhq.app';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(BASE + path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(d.error || 'Something went wrong. Try again.', r.status);
  return d as T;
}

const LOGIN_ERRORS: Record<string, string> = {
  invalid: 'That email and password don’t match. Try again.',
  locked: 'Too many failed attempts. Wait 15 minutes, then try again.',
  missing: 'Enter your email and password.',
  paused: 'Your company’s Groundwork account is paused. Contact your broker.',
  closed: 'That company’s Groundwork account has been closed.',
};

export type Account = { email: string; name: string; role: 'owner' | 'lead' | 'agent'; team?: string | null; sides?: string[]; mustChange?: boolean; company?: { id: string; name: string } };

export async function me(): Promise<Account | null> {
  try { return await api<Account>('/api/auth/me'); } catch (e) { if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null; throw e; }
}

export async function signIn(email: string, password: string): Promise<Account> {
  // The login endpoint answers with a redirect: back to /login?error=… or on to the app.
  const r = await fetch(BASE + '/api/auth/login', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const err = /[?&]error=([a-z]+)/.exec(r.url || '')?.[1];
  if (err) throw new Error(LOGIN_ERRORS[err] || 'Couldn’t sign in. Try again.');
  const acct = await me();
  if (!acct) throw new Error('Couldn’t sign in. Check your email and password.');
  return acct;
}

export async function signOut() {
  await fetch(BASE + '/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
}

// Calls, texts and email through Groundwork (Twilio + the agent's mailbox).
export type Mailbox = { provider: 'microsoft' | 'google'; address: string; connectedAt?: string; lastSyncAt?: string; error?: string };
export type CommStatus = { email?: boolean; emailFrom?: string; mailbox?: Mailbox | null; providers?: string[]; text?: boolean; textNumber?: string; voice?: boolean; phone?: { number?: string; cell?: string } } | null;
export const commStatus = () => api<CommStatus>('/api/comm/status').catch(() => null);
export async function sendComm(kind: 'text' | 'email' | 'call', body: Record<string, unknown>) {
  const d = await api<any>('/api/comm/' + kind, body);
  return d.outbox ? { outbox: d.outbox } : d.activity;
}
