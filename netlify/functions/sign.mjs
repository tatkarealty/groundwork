// Public signing pages. No login: the link itself identifies one signer.
import { makeDb } from '../lib/db.mjs';
import { makeStorage } from '../lib/storage.mjs';
import { makeMail, viaGroundwork } from '../lib/mail.mjs';
import { sameOrigin } from '../lib/auth-core.mjs';
import { handleSign } from '../lib/esign-core.mjs';
import { SIGN_HEADERS } from '../lib/session.mjs';
import { orgFromPath, orgSecret, baseFor, scopeStore, orgStatus } from '../lib/tenant.mjs';
import { getStore } from '@netlify/blobs';
import { STORE } from '../lib/session.mjs';
import { hooksFor } from '../lib/hooks.mjs';
import page from '../lib/sign-page.gen.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SIGN_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => {
  if (Number(req.headers.get('content-length') || 0) > 2_000_000) return { data: {} };
  try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; }
};

export default async (req) => {
  const url = new URL(req.url);
  // Other companies' links look like /o/<company>/sign/<token>.
  const { org, path } = orgFromPath(url.pathname);
  if (!org) return json({ error: 'Not found.' }, 404);
  const parts = path.split('/').filter(Boolean); // sign, <token> | sign, api, <token>, <action>
  if (parts[1] !== 'api') {
    if (req.method !== 'GET') return json({ error: 'Not found.' }, 404);
    return new Response(page, { status: 200, headers: { ...SIGN_HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });
  }
  if (req.method !== 'GET') {
    if (!sameOrigin(req)) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  const secret = orgSecret(Netlify.env.get('GW_SESSION_SECRET'), org);
  const env = { url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY'), org };
  const db = makeDb(env), storage = makeStorage(env);
  if (!db || !storage || !secret) return json({ error: 'Signing is temporarily unavailable.' }, 503);
  try {
    const raw = getStore({ name: STORE, consistency: 'strong' });
    const company = (await orgStatus(raw, { org })).info?.name || null;
    const mail = makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: viaGroundwork(company, Netlify.env.get('ESIGN_FROM')) });
    const hooks = hooksFor(scopeStore(raw, org), db, company);
    return await handleSign(req, { db, storage, mail, json, readBody, secret, origin: baseFor(url.origin, org), hooks }, parts[2], parts[3] || 'info');
  } catch (e) {
    if (e.status && e.status < 500) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: e.status ? e.message : 'Something went wrong. Try again.' }, 500);
  }
};

export const config = { path: ['/sign/*', '/o/*/sign/*'] };
