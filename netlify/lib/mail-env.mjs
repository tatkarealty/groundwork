// Everything the email code needs from Netlify: env vars, the encrypted mailbox store, storage and Resend.
import { getStore } from '@netlify/blobs';
import { STORE } from './session.mjs';
import { makeDb } from './db.mjs';
import { makeStorage } from './storage.mjs';
import { makeMail } from './mail.mjs';

export function mailContext(origin) {
  const get = (k) => Netlify.env.get(k);
  const env = Object.fromEntries(['MS_CLIENT_ID', 'MS_CLIENT_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].map((k) => [k, get(k)]));
  const store = getStore({ name: STORE, consistency: 'strong' });
  const kv = {
    get: (k) => store.get(k),
    set: (k, v) => store.set(k, v),
    delete: (k) => store.delete(k),
    list: async (prefix) => (await store.list({ prefix })).blobs.map((b) => b.key),
  };
  const sb = { url: get('SUPABASE_URL'), key: get('SUPABASE_SECRET_KEY') };
  const fallbackFrom = get('ESIGN_FROM') || '';
  return {
    env, kv, secret: get('GW_SESSION_SECRET'), origin: origin || get('URL') || 'https://groundhq.app',
    db: makeDb(sb), storage: makeStorage(sb),
    mail: makeMail({ key: get('RESEND_API_KEY'), from: fallbackFrom }), fallbackFrom,
    mailDomains: (get('MAIL_DOMAINS') || (fallbackFrom.match(/@([^>\s]+)/)?.[1] || '')).toLowerCase().split(/[\s,]+/).filter(Boolean),
  };
}
