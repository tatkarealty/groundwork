// One-time "set your password" links, for new self-serve owners and for "Forgot password".
// Only a hash of the token is stored, so the link in the email is the only copy of the key.
import { randomBytes, createHash } from 'node:crypto';

const keyFor = (token) => 'setup/' + createHash('sha256').update(String(token)).digest('hex');
export const SETUP_DAYS = 7;
export const RESET_HOURS = 1;

// Makes a link token for one login. purpose: 'welcome' | 'reset'.
export async function makeSetupToken(store, email, { now = Date.now, ms, purpose }) {
  const token = randomBytes(24).toString('base64url');
  await store.setJSON(keyFor(token), { email, purpose, exp: now() + ms, created: new Date(now()).toISOString() });
  return token;
}

// Looks a token up without using it (for showing the form).
export async function peekSetupToken(store, token, now = Date.now) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token || ''))) return null;
  const t = await store.get(keyFor(token), { type: 'json', consistency: 'strong' });
  return t && t.exp > now() ? t : null;
}

// Uses a token up. Returns its record, or null if it's unknown, used or expired.
export async function useSetupToken(store, token, now = Date.now) {
  const t = await peekSetupToken(store, token, now);
  if (t) await store.delete(keyFor(token));
  return t;
}
