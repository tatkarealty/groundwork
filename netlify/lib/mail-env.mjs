// Everything the email code needs from Netlify for one company: env vars, that company's
// encrypted mailbox store, database, files, secret and public link base.
import { getStore } from '@netlify/blobs';
import { STORE } from './session.mjs';
import { makeDb } from './db.mjs';
import { makeStorage } from './storage.mjs';
import { makeMail } from './mail.mjs';
import { MAIN, scopeStore, orgSecret, baseFor } from './tenant.mjs';

export function mailContext(origin, org = MAIN) {
  const get = (k) => Netlify.env.get(k);
  const env = Object.fromEntries(['MS_CLIENT_ID', 'MS_CLIENT_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].map((k) => [k, get(k)]));
  const store = scopeStore(getStore({ name: STORE, consistency: 'strong' }), org);
  const kv = {
    get: (k) => store.get(k),
    set: (k, v) => store.set(k, v),
    delete: (k) => store.delete(k),
    list: async (prefix) => (await store.list({ prefix })).blobs.map((b) => b.key),
  };
  const sb = { url: get('SUPABASE_URL'), key: get('SUPABASE_SECRET_KEY'), org };
  const fallbackFrom = get('ESIGN_FROM') || '';
  const site = origin || get('URL') || 'https://groundhq.app';
  return {
    org, env, kv, secret: orgSecret(get('GW_SESSION_SECRET'), org),
    // Public links (tracking, unsubscribe, signing, text status) carry the company in the path.
    origin: baseFor(site, org), site,
    db: makeDb(sb), storage: makeStorage(sb),
    mail: makeMail({ key: get('RESEND_API_KEY'), from: fallbackFrom }), fallbackFrom,
    mailDomains: (get('MAIL_DOMAINS') || (fallbackFrom.match(/@([^>\s]+)/)?.[1] || '')).toLowerCase().split(/[\s,]+/).filter(Boolean),
  };
}
