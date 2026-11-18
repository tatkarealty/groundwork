// Shared start of every signed-in API function: who is calling, which company they
// belong to, and that company's database, files, blobs and secret. Nothing here can
// reach another company's data.
import { getStore } from '@netlify/blobs';
import { currentUser, STORE } from './session.mjs';
import { makeDb } from './db.mjs';
import { makeStorage } from './storage.mjs';
import { orgStatus, scopeStore, orgSecret, baseFor, orgOf, applyAddOns } from './tenant.mjs';

export const supabaseEnv = () => ({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') });

// Returns { error: Response } or the caller's context.
export async function signedIn(req, json) {
  const secret = Netlify.env.get('GW_SESSION_SECRET');
  const raw = getStore({ name: STORE, consistency: 'strong' });
  let allUsers = {};
  const me = await currentUser(req, secret, async () => (allUsers = (await raw.get('users', { type: 'json' })) || {}));
  if (!me) return { error: json({ error: 'Not signed in.' }, 401) };
  if (me.mustChange) return { error: json({ error: 'Set a new password first.' }, 403) };
  const st = await orgStatus(raw, me);
  if (st.blocked) return { error: json({ error: st.blocked === 'suspended' ? 'This company’s account is paused.' : st.blocked === 'trial' ? 'Your free trial has ended. Add a card in Billing to keep going.' : 'This company no longer exists.' }, 403) };
  applyAddOns(me, st.info);
  const org = orgOf(me);
  // Only logins from the same company exist as far as this request is concerned.
  const authUsers = Object.fromEntries(Object.entries(allUsers).filter(([, u]) => orgOf(u) === org));
  const sb = supabaseEnv();
  return {
    me, org, orgInfo: st.info, authUsers, rawStore: raw,
    store: scopeStore(raw, org),
    secret: orgSecret(secret, org), sessionSecret: secret,
    db: makeDb({ ...sb, org }), storage: makeStorage({ ...sb, org }),
    base: baseFor(new URL(req.url).origin, org),
  };
}
